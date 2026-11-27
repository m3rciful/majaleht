// Building structure in the database. Shared by the seed and the building
// wizard. Functions take `db` (or a transaction) as the first argument.
import type { DbOrTx } from "@/db/client";
import {
  apartments,
  buildingRoles,
  buildingRules,
  buildings,
  meters,
  staircases,
} from "@/db/schema";
import type { GeneratedStaircase } from "@/lib/building/layout";
import { type BuildingRules, defaultBuildingRules } from "@/lib/building/rules";
import {
  previewBuilding,
  rulesFromWizard,
  type BuildingWizardInput,
} from "@/lib/building/wizard";

type NewBuilding = typeof buildings.$inferInsert;

export type CreateBuildingInput = {
  building: NewBuilding;
  /** Output of `generateBuildingLayout`. */
  staircases: GeneratedStaircase[];
  rules?: BuildingRules;
};

/**
 * Creates a building with its rules, staircases, apartments and meters (from
 * the rules' meter template) in one transaction. Returns the building id.
 */
export async function createBuildingWithStructure(
  db: DbOrTx,
  input: CreateBuildingInput,
): Promise<string> {
  const rules = input.rules ?? defaultBuildingRules();

  return db.transaction(async (tx) => {
    const [building] = await tx
      .insert(buildings)
      .values(input.building)
      .returning({ id: buildings.id });
    if (!building) throw new Error("Building was not created");

    await tx.insert(buildingRules).values({ buildingId: building.id, rules });

    for (const s of input.staircases) {
      const [staircase] = await tx
        .insert(staircases)
        .values({
          buildingId: building.id,
          number: s.number,
          floors: s.floors,
          floorLayout: s.floorLayout,
          floorOverrides: s.floorOverrides,
          firstApartmentNumber: s.firstApartmentNumber,
        })
        .returning({ id: staircases.id });
      if (!staircase) throw new Error(`Staircase ${s.number} was not created`);
      if (s.apartments.length === 0) continue;

      const created = await tx
        .insert(apartments)
        .values(
          s.apartments.map((a) => ({
            buildingId: building.id,
            staircaseId: staircase.id,
            number: a.number,
            floor: a.floor,
            position: a.position,
            rooms: a.rooms,
            areaM2: a.areaM2,
          })),
        )
        .returning({ id: apartments.id });

      const meterRows = created.flatMap((apartment) =>
        rules.meterTemplate.map((m) => ({
          apartmentId: apartment.id,
          type: m.type,
          location: m.location,
        })),
      );
      if (meterRows.length > 0) await tx.insert(meters).values(meterRows);
    }

    return building.id;
  });
}

/**
 * Creates a building from the wizard (src/lib/building/wizard.ts): structure,
 * rules with the chosen meters and, if asked, the admin as chairman.
 */
export async function createBuildingFromWizard(
  db: DbOrTx,
  input: BuildingWizardInput,
  adminId: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    const buildingId = await createBuildingWithStructure(tx, {
      building: {
        kuName: input.building.kuName,
        kuRegCode: input.building.kuRegCode || null,
        address: input.building.address,
        builtYear: input.building.builtYear,
        floors: Math.max(...input.sections.map((s) => s.floors)),
        hasElevator: input.building.hasElevator,
        heatingType: input.building.heatingType,
        source: "manual",
      },
      staircases: previewBuilding(input),
      rules: rulesFromWizard(input),
    });
    if (input.makeMeChairman) {
      await tx.insert(buildingRoles).values({
        buildingId,
        userId: adminId,
        role: "chairman",
        assignedBy: adminId,
      });
    }
    return buildingId;
  });
}
