// Database constraints that protect the rules from docs/data-model.md.
import { describe, expect } from "vitest";
import { apartments, buildingRules, meters } from "@/db/schema";
import { parseBuildingRules } from "@/lib/building/rules";
import { dbTest as test, expectConstraintError } from "@/test/db";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import { eq } from "drizzle-orm";

describe("building structure", () => {
  test("creates apartments, default rules and meters", async ({ tx }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    expect(rows.map((a) => a.number)).toEqual(["1", "2", "3", "4"]);

    const [stored] = await tx
      .select()
      .from(buildingRules)
      .where(eq(buildingRules.buildingId, buildingId));
    expect(parseBuildingRules(stored?.rules).readingsDeadlineDay).toBe(28);

    const apartmentMeters = await tx
      .select()
      .from(meters)
      .where(eq(meters.apartmentId, rows[0]!.id));
    expect(apartmentMeters.map((m) => m.type).sort()).toEqual([
      "cold_water",
      "gas",
      "hot_water",
    ]);
  });

  test("apartment numbers are unique within a building", async ({ tx }) => {
    const { buildingId, staircase } = await createBuilding(tx);
    await expectConstraintError(
      tx,
      "apartments_buildingId_number_unique",
      (sp) =>
        sp.insert(apartments).values({
          buildingId,
          staircaseId: staircase.id,
          number: "1",
          floor: 1,
        }),
    );
  });

  test("an apartment cannot point to another building's staircase", async ({
    tx,
  }) => {
    const first = await createBuilding(tx);
    const second = await createBuilding(tx);
    await expectConstraintError(
      tx,
      "apartments_staircase_same_building_fk",
      (sp) =>
        sp.insert(apartments).values({
          buildingId: first.buildingId,
          staircaseId: second.staircase.id,
          number: "99",
          floor: 1,
        }),
    );
  });
});

describe("roles", () => {
  test("a building has only one chairman", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    await addBuildingRole(tx, { buildingId, role: "chairman" });
    await addBuildingRole(tx, { buildingId, role: "board_member" });
    await addBuildingRole(tx, { buildingId, role: "board_member" });

    const other = await createUser(tx);
    await expectConstraintError(tx, "building_roles_one_chairman", (sp) =>
      addBuildingRole(sp, { buildingId, userId: other.id, role: "chairman" }),
    );
  });
});

describe("apartment members", () => {
  test("only one active voting representative per apartment", async ({
    tx,
  }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartmentId = rows[0]!.id;
    await addMember(tx, {
      apartmentId,
      relation: "owner",
      isVotingRepresentative: true,
    });
    await addMember(tx, { apartmentId, relation: "owner" });

    await expectConstraintError(
      tx,
      "apartment_members_one_representative",
      (sp) =>
        addMember(sp, {
          apartmentId,
          relation: "owner",
          isVotingRepresentative: true,
        }),
    );
  });

  test("a former representative does not block a new one", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartmentId = rows[0]!.id;
    await addMember(tx, {
      apartmentId,
      relation: "owner",
      isVotingRepresentative: true,
      validFrom: "2020-01-01",
      validTo: "2025-12-31",
    });
    const current = await addMember(tx, {
      apartmentId,
      relation: "owner",
      isVotingRepresentative: true,
    });
    expect(current.isVotingRepresentative).toBe(true);
  });

  test("a resident cannot be the voting representative", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx);
    await expectConstraintError(
      tx,
      "apartment_members_representative_is_owner",
      (sp) =>
        addMember(sp, {
          apartmentId: rows[0]!.id,
          relation: "resident",
          isVotingRepresentative: true,
        }),
    );
  });

  test("a person is an active member of an apartment only once", async ({
    tx,
  }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartmentId = rows[0]!.id;
    const member = await addMember(tx, { apartmentId, relation: "resident" });
    await expectConstraintError(tx, "apartment_members_one_active", (sp) =>
      addMember(sp, {
        apartmentId,
        userId: member.userId,
        relation: "owner",
      }),
    );
  });
});
