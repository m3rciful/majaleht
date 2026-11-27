import { eq, sql } from "drizzle-orm";
import { describe, expect } from "vitest";
import {
  apartments,
  buildingRoles,
  buildingRules,
  buildings,
  meters,
} from "@/db/schema";
import { parseBuildingRules } from "@/lib/building/rules";
import type { BuildingWizardInput } from "@/lib/building/wizard";
import { dbTest as test } from "@/test/db";
import { createUser } from "@/test/factories";
import { createBuildingFromWizard } from "./buildings";

const input: BuildingWizardInput = {
  building: {
    kuName: "Pargi 2 KÜ",
    kuRegCode: "",
    address: "Pargi 2, Tartu",
    builtYear: null,
    hasElevator: true,
    heatingType: null,
  },
  sections: [{ id: "A", floors: 2, apartmentsPerFloor: 2 }],
  staircases: [
    { section: "A", emptyFloors: [] },
    { section: "A", emptyFloors: [1] },
  ],
  numbering: { mode: "continuous", start: 1 },
  meters: ["cold_water", "electricity"],
  expectedApartments: null,
  makeMeChairman: true,
};

describe("createBuildingFromWizard", () => {
  test("creates structure, rules, meters and the chairman", async ({ tx }) => {
    const admin = await createUser(tx, { isSystemAdmin: true });
    const id = await createBuildingFromWizard(tx, input, admin.id);

    const [building] = await tx
      .select()
      .from(buildings)
      .where(eq(buildings.id, id));
    expect(building).toMatchObject({
      kuName: "Pargi 2 KÜ",
      kuRegCode: null,
      floors: 2,
      hasElevator: true,
    });

    const numbers = await tx
      .select({ number: apartments.number })
      .from(apartments)
      .where(eq(apartments.buildingId, id))
      .orderBy(sql`${apartments.number}::int`);
    // Staircase 2 has no apartments on floor 1: 4 + 2
    expect(numbers.map((n) => n.number)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);

    const [{ count } = { count: 0 }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(meters)
      .innerJoin(apartments, eq(apartments.id, meters.apartmentId))
      .where(eq(apartments.buildingId, id));
    expect(count).toBe(6 * 2);

    const [rules] = await tx
      .select()
      .from(buildingRules)
      .where(eq(buildingRules.buildingId, id));
    expect(parseBuildingRules(rules?.rules).faultCategories).toContain(
      "elevator",
    );

    const roles = await tx
      .select()
      .from(buildingRoles)
      .where(eq(buildingRoles.buildingId, id));
    expect(roles).toMatchObject([{ userId: admin.id, role: "chairman" }]);
  });

  test("assigns no chairman unless asked", async ({ tx }) => {
    const admin = await createUser(tx, { isSystemAdmin: true });
    const id = await createBuildingFromWizard(
      tx,
      { ...input, makeMeChairman: false },
      admin.id,
    );
    const roles = await tx
      .select()
      .from(buildingRoles)
      .where(eq(buildingRoles.buildingId, id));
    expect(roles).toEqual([]);
  });
});
