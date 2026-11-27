import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { buildingRules, memberPermissions } from "@/db/schema";
import { defaultBuildingRules } from "@/lib/building/rules";
import { can } from "@/lib/permissions";
import { dbTest as test } from "@/test/db";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import { getBuildingAccess } from "./access";
import { getUserBuildings } from "./user-buildings";

describe("getBuildingAccess", () => {
  test("loads roles, memberships, granted permissions and rule defaults", async ({
    tx,
  }) => {
    const { buildingId, apartments } = await createBuilding(tx);
    const user = await createUser(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: user.id,
      role: "accountant",
    });
    const member = await addMember(tx, {
      apartmentId: apartments[0]!.id,
      userId: user.id,
      relation: "resident",
    });
    await tx
      .insert(memberPermissions)
      .values({ memberId: member.id, permission: "members.invite" });

    const access = await getBuildingAccess(tx, user, buildingId);
    expect(access).toEqual({
      isSystemAdmin: false,
      roles: ["accountant"],
      memberships: [
        {
          apartmentId: apartments[0]!.id,
          relation: "resident",
          isVotingRepresentative: false,
          permissions: ["members.invite"],
        },
      ],
      residentDefaults: ["readings.submit", "faults.create"],
    });
    expect(can(access, "members.invite", apartments[0]!.id)).toBe(true);
    expect(can(access, "readings.export")).toBe(true);
  });

  test("uses the building's own resident defaults", async ({ tx }) => {
    const { buildingId, apartments } = await createBuilding(tx);
    await tx
      .update(buildingRules)
      .set({
        rules: { ...defaultBuildingRules(), residentDefaultPermissions: [] },
      })
      .where(eq(buildingRules.buildingId, buildingId));
    const user = await createUser(tx);
    await addMember(tx, {
      apartmentId: apartments[0]!.id,
      userId: user.id,
      relation: "resident",
    });

    const access = await getBuildingAccess(tx, user, buildingId);
    expect(can(access, "readings.submit", apartments[0]!.id)).toBe(false);
  });

  test("ignores ended memberships and other buildings", async ({ tx }) => {
    const here = await createBuilding(tx);
    const elsewhere = await createBuilding(tx);
    const user = await createUser(tx);
    await addMember(tx, {
      apartmentId: here.apartments[0]!.id,
      userId: user.id,
      relation: "owner",
      validFrom: "2020-01-01",
      validTo: "2024-01-01",
    });
    await addBuildingRole(tx, {
      buildingId: elsewhere.buildingId,
      userId: user.id,
      role: "chairman",
    });

    const access = await getBuildingAccess(tx, user, here.buildingId);
    expect(access.roles).toEqual([]);
    expect(access.memberships).toEqual([]);
    expect(can(access, "announcements.read")).toBe(false);
  });
});

describe("system admin", () => {
  test("sees every building but gets no content rights from that", async ({
    tx,
  }) => {
    const a = await createBuilding(tx);
    const b = await createBuilding(tx);
    const admin = await createUser(tx, { isSystemAdmin: true });

    const visible = await getUserBuildings(tx, admin.id, {
      allBuildings: true,
    });
    expect(visible.map((x) => x.id)).toEqual(
      expect.arrayContaining([a.buildingId, b.buildingId]),
    );
    expect(await getUserBuildings(tx, admin.id)).toEqual([]);

    const access = await getBuildingAccess(tx, admin, a.buildingId);
    expect(can(access, "chairman.assign")).toBe(true);
    expect(can(access, "board.manage")).toBe(true);
    expect(can(access, "announcements.read")).toBe(false);
    expect(can(access, "readings.manage")).toBe(false);
  });
});
