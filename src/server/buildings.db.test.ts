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

  test("saves registry data and exact apartment values", async ({ tx }) => {
    const admin = await createUser(tx, { isSystemAdmin: true });
    const id = await createBuildingFromWizard(
      tx,
      {
        ...input,
        registry: {
          ehrCode: "102011470",
          energyClass: "E",
          apartments: [1, 2, 3, 4, 5, 6].map((n) => ({
            number: String(n),
            // Staircase 2 starts on floor 2: apartments 5 and 6
            floor: n <= 4 ? Math.ceil(n / 2) : 2,
            rooms: 2,
            areaM2: 40 + n / 10,
          })),
        },
      },
      admin.id,
    );

    const [building] = await tx
      .select()
      .from(buildings)
      .where(eq(buildings.id, id));
    expect(building).toMatchObject({
      ehrCode: "102011470",
      energyClass: "E",
      source: "registry",
      totalApartmentAreaM2: 242.1,
    });
    const rows = await tx
      .select({ number: apartments.number, areaM2: apartments.areaM2 })
      .from(apartments)
      .where(eq(apartments.buildingId, id))
      .orderBy(sql`${apartments.number}::int`);
    expect(rows.map((r) => r.areaM2)).toEqual([
      40.1, 40.2, 40.3, 40.4, 40.5, 40.6,
    ]);
  });

  test("a building entered by hand has no registry data", async ({ tx }) => {
    const admin = await createUser(tx, { isSystemAdmin: true });
    const id = await createBuildingFromWizard(tx, input, admin.id);
    const [building] = await tx
      .select()
      .from(buildings)
      .where(eq(buildings.id, id));
    expect(building).toMatchObject({
      ehrCode: null,
      energyClass: null,
      totalApartmentAreaM2: null,
      source: "manual",
    });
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
