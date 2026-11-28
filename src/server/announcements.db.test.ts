import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { announcements, apartments } from "@/db/schema";
import type { AnnouncementValues } from "@/lib/announcements";
import type { BuildingAccess } from "@/lib/permissions";
import { dbTest as test, expectConstraintError } from "@/test/db";
import { createBuilding, createUser } from "@/test/factories";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncement,
  getAnnouncementBuildingId,
  getAnnouncementScope,
  listAnnouncements,
  updateAnnouncement,
} from "./announcements";

const TODAY = "2026-11-28";

const values = (
  overrides: Partial<AnnouncementValues> = {},
): AnnouncementValues => ({
  title: "Water off",
  body: "On **Monday**.",
  staircaseId: null,
  isPinned: false,
  visibleUntil: null,
  ...overrides,
});

const access = (overrides: Partial<BuildingAccess> = {}): BuildingAccess => ({
  isSystemAdmin: false,
  roles: [],
  memberships: [],
  residentDefaults: [],
  ...overrides,
});

const resident = (apartmentId: string) =>
  access({
    memberships: [
      {
        apartmentId,
        relation: "resident",
        isVotingRepresentative: false,
        permissions: [],
      },
    ],
  });

async function create(
  tx: Parameters<typeof createAnnouncement>[0],
  buildingId: string,
  userId: string,
  overrides: Partial<AnnouncementValues> & { publishedAt?: Date } = {},
) {
  const { publishedAt, ...rest } = overrides;
  const result = await createAnnouncement(tx, buildingId, values(rest), userId);
  if (result.status !== "saved") throw new Error(result.status);
  if (publishedAt) {
    await tx
      .update(announcements)
      .set({ publishedAt })
      .where(eq(announcements.id, result.id));
  }
  return result.id;
}

describe("announcements", () => {
  test("residents see the building's and their staircase's, until the end date", async ({
    tx,
  }) => {
    const { buildingId, staircases } = await createBuilding(tx, {
      staircaseCount: 2,
    });
    const [first, second] = staircases;
    const author = await createUser(tx);
    const [apartmentInFirst] = await tx
      .select({ id: apartments.id })
      .from(apartments)
      .where(eq(apartments.staircaseId, first!.id));

    const whole = await create(tx, buildingId, author.id, {
      title: "Whole",
    });
    const mine = await create(tx, buildingId, author.id, {
      title: "Mine",
      staircaseId: first!.id,
    });
    const other = await create(tx, buildingId, author.id, {
      title: "Other",
      staircaseId: second!.id,
    });
    const lastDay = await create(tx, buildingId, author.id, {
      title: "Last day",
      visibleUntil: TODAY,
    });
    const expired = await create(tx, buildingId, author.id, {
      title: "Expired",
      visibleUntil: "2026-11-27",
    });

    const residentScope = await getAnnouncementScope(
      tx,
      resident(apartmentInFirst!.id),
    );
    expect(residentScope).toEqual({ all: false, staircaseIds: [first!.id] });
    const seen = await listAnnouncements(tx, buildingId, residentScope, TODAY);
    expect(seen.map((a) => a.id).sort()).toEqual([whole, mine, lastDay].sort());
    expect(seen.find((a) => a.id === mine)?.staircaseNumber).toBe(1);
    expect(
      await getAnnouncement(tx, buildingId, other, residentScope, TODAY),
    ).toBeNull();
    expect(
      await getAnnouncement(tx, buildingId, expired, residentScope, TODAY),
    ).toBeNull();

    // The board sees everything; expired ones are marked
    const boardScope = await getAnnouncementScope(
      tx,
      access({ roles: ["board_member"] }),
    );
    expect(boardScope).toEqual({ all: true });
    const all = await listAnnouncements(tx, buildingId, boardScope, TODAY);
    expect(all).toHaveLength(5);
    expect(all.find((a) => a.id === expired)?.isExpired).toBe(true);
    expect(all.find((a) => a.id === lastDay)?.isExpired).toBe(false);
    expect(all.find((a) => a.id === whole)?.authorName).toBe(author.name);
  });

  test("someone without an apartment sees only the whole building's", async ({
    tx,
  }) => {
    const { buildingId, staircase } = await createBuilding(tx);
    const author = await createUser(tx);
    const whole = await create(tx, buildingId, author.id);
    await create(tx, buildingId, author.id, { staircaseId: staircase.id });
    // Scope only: such a user has no announcements.read (pages check it)
    const scope = await getAnnouncementScope(
      tx,
      access({ roles: ["accountant"] }),
    );
    const seen = await listAnnouncements(tx, buildingId, scope, TODAY);
    expect(seen.map((a) => a.id)).toEqual([whole]);
  });

  test("pinned first, then the newest", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const author = await createUser(tx);
    const old = await create(tx, buildingId, author.id, {
      publishedAt: new Date("2026-01-01T10:00:00Z"),
    });
    const pinnedOld = await create(tx, buildingId, author.id, {
      isPinned: true,
      publishedAt: new Date("2025-01-01T10:00:00Z"),
    });
    const recent = await create(tx, buildingId, author.id, {
      publishedAt: new Date("2026-11-01T10:00:00Z"),
    });
    const list = await listAnnouncements(tx, buildingId, { all: true }, TODAY);
    expect(list.map((a) => a.id)).toEqual([pinnedOld, recent, old]);
  });

  test("other buildings' announcements stay apart", async ({ tx }) => {
    const a = await createBuilding(tx);
    const b = await createBuilding(tx);
    const author = await createUser(tx);
    const id = await create(tx, a.buildingId, author.id);

    expect(
      await listAnnouncements(tx, b.buildingId, { all: true }, TODAY),
    ).toEqual([]);
    expect(
      await getAnnouncement(tx, b.buildingId, id, { all: true }, TODAY),
    ).toBeNull();
    expect(await getAnnouncementBuildingId(tx, id)).toBe(a.buildingId);
    // Edit and delete through another building do nothing
    expect(
      await updateAnnouncement(tx, b.buildingId, id, values(), author.id),
    ).toBeNull();
    expect(await deleteAnnouncement(tx, b.buildingId, id)).toBe(false);
    // A staircase of another building is refused
    expect(
      await createAnnouncement(
        tx,
        a.buildingId,
        values({ staircaseId: b.staircase.id }),
        author.id,
      ),
    ).toEqual({ status: "badStaircase" });
  });

  test("edited and deleted; the editor is recorded", async ({ tx }) => {
    const { buildingId, staircase } = await createBuilding(tx);
    const author = await createUser(tx);
    const editor = await createUser(tx);
    const id = await create(tx, buildingId, author.id);

    expect(
      await updateAnnouncement(
        tx,
        buildingId,
        id,
        values({
          title: "Water off on Tuesday",
          staircaseId: staircase.id,
          isPinned: true,
          visibleUntil: "2026-12-05",
        }),
        editor.id,
      ),
    ).toEqual({ status: "saved", id });
    const [row] = await tx
      .select()
      .from(announcements)
      .where(eq(announcements.id, id));
    expect(row).toMatchObject({
      title: "Water off on Tuesday",
      staircaseId: staircase.id,
      isPinned: true,
      visibleUntil: "2026-12-05",
      authorId: author.id,
      updatedBy: editor.id,
    });

    expect(await deleteAnnouncement(tx, buildingId, id)).toBe(true);
    expect(await getAnnouncementBuildingId(tx, id)).toBeNull();
  });

  test("the database refuses an empty title and a foreign staircase", async ({
    tx,
  }) => {
    const a = await createBuilding(tx);
    const b = await createBuilding(tx);
    await expectConstraintError(tx, "announcements_title_not_empty", (sp) =>
      sp
        .insert(announcements)
        .values({ buildingId: a.buildingId, title: "  ", body: "x" }),
    );
    await expectConstraintError(
      tx,
      "announcements_staircase_same_building_fk",
      (sp) =>
        sp.insert(announcements).values({
          buildingId: a.buildingId,
          staircaseId: b.staircase.id,
          title: "x",
          body: "x",
        }),
    );
  });
});
