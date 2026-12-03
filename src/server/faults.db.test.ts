import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import type { DbOrTx } from "@/db/client";
import { faultReportComments, faultReports, files } from "@/db/schema";
import { can } from "@/lib/permissions";
import type { FaultValues } from "@/lib/faults";
import { dbTest as test, expectConstraintError } from "@/test/db";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import { getBuildingAccess } from "./access";
import {
  addFaultComment,
  createFault,
  deleteFault,
  getFault,
  listFaults,
  setFaultStatus,
  type FaultViewer,
  type StoredPhoto,
} from "./faults";

const values = (overrides: Partial<FaultValues> = {}): FaultValues => ({
  title: "No light on the 3rd floor",
  description: "The lamp is broken.",
  category: "electrical",
  apartmentId: null,
  locationNote: null,
  ...overrides,
});

const photo = (): StoredPhoto => {
  const id = crypto.randomUUID();
  return {
    storageKey: `${id.slice(0, 2)}/${id}`,
    sha256: "0".repeat(64),
    sizeBytes: 1000,
    width: 2000,
    height: 1500,
  };
};

async function viewerOf(
  db: DbOrTx,
  userId: string,
  buildingId: string,
): Promise<FaultViewer> {
  const access = await getBuildingAccess(
    db,
    { id: userId, isSystemAdmin: false },
    buildingId,
  );
  return {
    userId,
    access,
    canManage: can(access, "faults.manage"),
    canReportCommon: can(access, "faults.create"),
  };
}

/** A building with a reporter (apt 1), a flatmate (apt 1), a neighbor (apt 2) and the chairman. */
async function setup(db: DbOrTx) {
  const { buildingId, apartments } = await createBuilding(db);
  const [apt1, apt2] = apartments;
  const reporter = await createUser(db, { name: "Rita Reporter" });
  const flatmate = await createUser(db, { name: "Flo Flatmate" });
  const neighbor = await createUser(db, { name: "Ned Neighbor" });
  const chair = await createUser(db, { name: "Chair Person" });
  await addMember(db, {
    apartmentId: apt1!.id,
    userId: reporter.id,
    relation: "resident",
  });
  await addMember(db, {
    apartmentId: apt1!.id,
    userId: flatmate.id,
    relation: "owner",
  });
  await addMember(db, {
    apartmentId: apt2!.id,
    userId: neighbor.id,
    relation: "owner",
  });
  await addBuildingRole(db, { buildingId, userId: chair.id, role: "chairman" });
  const viewer = (userId: string) => viewerOf(db, userId, buildingId);
  return {
    buildingId,
    apt1: apt1!,
    reporter,
    flatmate,
    neighbor,
    chair,
    viewer,
  };
}

describe("fault reports", () => {
  test("a report with photos", async ({ tx }) => {
    const { buildingId, reporter, viewer } = await setup(tx);
    const id = await createFault(
      tx,
      buildingId,
      values({ locationNote: "Staircase 1" }),
      [photo(), photo()],
      reporter.id,
    );
    const fault = await getFault(tx, buildingId, id, await viewer(reporter.id));
    expect(fault).toMatchObject({
      title: "No light on the 3rd floor",
      status: "new",
      apartmentNumber: null,
      locationNote: "Staircase 1",
      reporterName: "Rita Reporter",
      history: [],
      isParticipant: true,
    });
    expect(fault?.photos.map((p) => [p.width, p.height])).toEqual([
      [2000, 1500],
      [2000, 1500],
    ]);
    const stored = await tx
      .select({ mime: files.mime })
      .from(files)
      .where(eq(files.buildingId, buildingId));
    expect(stored.map((f) => f.mime)).toEqual(["image/jpeg", "image/jpeg"]);
  });

  test("common areas for everybody, an apartment for its people and the board", async ({
    tx,
  }) => {
    const { buildingId, apt1, reporter, flatmate, neighbor, chair, viewer } =
      await setup(tx);
    await createFault(
      tx,
      buildingId,
      values({ title: "Lamp" }),
      [],
      reporter.id,
    );
    await createFault(
      tx,
      buildingId,
      values({ title: "Leak", apartmentId: apt1.id, category: "plumbing" }),
      [],
      reporter.id,
    );
    const titles = async (userId: string) =>
      (await listFaults(tx, buildingId, await viewer(userId), "open"))
        .map((f) => f.title)
        .sort();
    expect(await titles(reporter.id)).toEqual(["Lamp", "Leak"]);
    expect(await titles(flatmate.id)).toEqual(["Lamp", "Leak"]);
    expect(await titles(chair.id)).toEqual(["Lamp", "Leak"]);
    expect(await titles(neighbor.id)).toEqual(["Lamp"]);
  });

  test("status changes and comments make the history", async ({ tx }) => {
    const { buildingId, reporter, chair, viewer } = await setup(tx);
    const id = await createFault(tx, buildingId, values(), [], reporter.id);
    expect(
      await setFaultStatus(tx, buildingId, id, "in_progress", null, chair.id),
    ).toBe("changed");
    expect(
      await addFaultComment(tx, buildingId, id, "Thank you!", reporter.id),
    ).toBe(true);
    // Same status without a note: nothing; with a note: just a comment
    expect(
      await setFaultStatus(tx, buildingId, id, "in_progress", null, chair.id),
    ).toBe("unchanged");
    expect(
      await setFaultStatus(
        tx,
        buildingId,
        id,
        "in_progress",
        "Electrician on Monday",
        chair.id,
      ),
    ).toBe("noted");
    await setFaultStatus(tx, buildingId, id, "resolved", "Fixed", chair.id);

    const fault = await getFault(tx, buildingId, id, await viewer(reporter.id));
    expect(fault?.status).toBe("resolved");
    expect(
      fault?.history.map((e) => [e.statusFrom, e.statusTo, e.body]),
    ).toEqual([
      ["new", "in_progress", null],
      [null, null, "Thank you!"],
      [null, null, "Electrician on Monday"],
      ["in_progress", "resolved", "Fixed"],
    ]);

    const chairView = await viewer(chair.id);
    expect(await listFaults(tx, buildingId, chairView, "open")).toEqual([]);
    expect(
      (await listFaults(tx, buildingId, chairView, "closed")).map((f) => [
        f.id,
        f.commentCount,
      ]),
    ).toEqual([[id, 2]]);
    // Another building's id changes nothing
    const other = await createBuilding(tx);
    expect(
      await setFaultStatus(tx, other.buildingId, id, "new", null, chair.id),
    ).toBe("missing");
    expect(await addFaultComment(tx, other.buildingId, id, "x", chair.id)).toBe(
      false,
    );
  });

  test("other residents see only the board's names", async ({ tx }) => {
    const { buildingId, reporter, neighbor, chair, viewer } = await setup(tx);
    const id = await createFault(tx, buildingId, values(), [], reporter.id);
    await addFaultComment(tx, buildingId, id, "More details", reporter.id);
    await setFaultStatus(tx, buildingId, id, "in_progress", "On it", chair.id);

    const fault = await getFault(tx, buildingId, id, await viewer(neighbor.id));
    expect(fault?.isParticipant).toBe(false);
    expect(fault?.reporterName).toBeNull();
    expect(fault?.history.map((e) => [e.authorName, e.authorIsBoard])).toEqual([
      [null, false],
      ["Chair Person", true],
    ]);
  });

  test("deleting removes the photos' file rows and returns their keys", async ({
    tx,
  }) => {
    const { buildingId, reporter } = await setup(tx);
    const photos = [photo(), photo()];
    const id = await createFault(tx, buildingId, values(), photos, reporter.id);
    const other = await createBuilding(tx);
    expect(await deleteFault(tx, other.buildingId, id)).toBeNull();
    expect((await deleteFault(tx, buildingId, id))?.sort()).toEqual(
      photos.map((p) => p.storageKey).sort(),
    );
    expect(
      await tx.select().from(files).where(eq(files.buildingId, buildingId)),
    ).toEqual([]);
  });

  test("the apartment must be in the same building", async ({ tx }) => {
    const { buildingId } = await setup(tx);
    const other = await createBuilding(tx);
    await expectConstraintError(
      tx,
      "fault_reports_apartment_same_building_fk",
      (sp) =>
        sp.insert(faultReports).values({
          ...values(),
          buildingId,
          apartmentId: other.apartments[0]!.id,
        }),
    );
  });

  test("a history entry needs a text or a status", async ({ tx }) => {
    const { buildingId, reporter } = await setup(tx);
    const id = await createFault(tx, buildingId, values(), [], reporter.id);
    await expectConstraintError(tx, "fault_report_comments_not_empty", (sp) =>
      sp.insert(faultReportComments).values({ reportId: id, body: "  " }),
    );
  });
});
