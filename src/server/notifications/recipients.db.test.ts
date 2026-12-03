import { describe, expect } from "vitest";
import { dbTest as test } from "@/test/db";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import {
  getNotificationPreferences,
  setNotificationPreference,
} from "./preferences";
import {
  announcementRecipients,
  boardRecipients,
  faultReporterRecipient,
} from "./recipients";

describe("notification recipients", () => {
  test("announcements: the board and current people of the staircase", async ({
    tx,
  }) => {
    const { buildingId, staircases, apartments } = await createBuilding(tx, {
      staircaseCount: 2,
    });
    const [first, second] = staircases;
    const inFirst = apartments.find((a) => a.staircaseId === first!.id)!;
    const inSecond = apartments.find((a) => a.staircaseId === second!.id)!;

    const chair = await createUser(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: chair.id,
      role: "chairman",
    });
    const board = await createUser(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: board.id,
      role: "board_member",
    });
    const accountant = await createUser(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: accountant.id,
      role: "accountant",
    });
    const owner = await createUser(tx, { locale: "et" });
    await addMember(tx, {
      apartmentId: inFirst.id,
      userId: owner.id,
      relation: "owner",
    });
    const resident = await createUser(tx);
    await addMember(tx, {
      apartmentId: inSecond.id,
      userId: resident.id,
      relation: "resident",
    });
    const movedOut = await createUser(tx);
    await addMember(tx, {
      apartmentId: inFirst.id,
      userId: movedOut.id,
      relation: "resident",
      validFrom: "2020-01-01",
      validTo: "2021-01-01",
    });
    const inactive = await createUser(tx, { isActive: false });
    await addMember(tx, {
      apartmentId: inFirst.id,
      userId: inactive.id,
      relation: "resident",
    });
    const optedOut = await createUser(tx);
    await addMember(tx, {
      apartmentId: inFirst.id,
      userId: optedOut.id,
      relation: "resident",
    });
    await setNotificationPreference(tx, optedOut.id, "announcement", false);
    // Off for another kind only: still gets announcements
    await setNotificationPreference(tx, resident.id, "fault_new", false);

    const ids = async (staircaseId: string | null) =>
      (await announcementRecipients(tx, buildingId, staircaseId, chair.id))
        .map((r) => r.id)
        .sort();
    expect(await ids(null)).toEqual([board.id, owner.id, resident.id].sort());
    expect(await ids(first!.id)).toEqual([board.id, owner.id].sort());
    const byBoardMember = await announcementRecipients(
      tx,
      buildingId,
      first!.id,
      board.id,
    );
    expect(byBoardMember.map((r) => r.id).sort()).toEqual(
      [chair.id, owner.id].sort(),
    );
    expect(byBoardMember.find((r) => r.id === owner.id)).toEqual({
      id: owner.id,
      email: owner.email,
      name: owner.name,
      locale: "et",
    });
  });

  test("fault reports: the board; status: the reporter", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const chair = await createUser(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: chair.id,
      role: "chairman",
    });
    const board = await createUser(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: board.id,
      role: "board_member",
    });
    await setNotificationPreference(tx, board.id, "fault_new", false);
    const reporter = await createUser(tx);

    expect(
      (await boardRecipients(tx, buildingId, reporter.id)).map((r) => r.id),
    ).toEqual([chair.id]);
    expect(await boardRecipients(tx, buildingId, chair.id)).toEqual([]);

    expect((await faultReporterRecipient(tx, reporter.id, chair.id))?.id).toBe(
      reporter.id,
    );
    expect(await faultReporterRecipient(tx, chair.id, chair.id)).toBeNull();
    expect(await faultReporterRecipient(tx, null, chair.id)).toBeNull();
    await setNotificationPreference(tx, reporter.id, "fault_status", false);
    expect(await faultReporterRecipient(tx, reporter.id, chair.id)).toBeNull();
    expect(await getNotificationPreferences(tx, reporter.id)).toEqual({
      announcement: true,
      fault_new: true,
      fault_status: false,
    });
  });
});
