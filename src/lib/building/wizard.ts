// Building wizard input (docs/data-model.md, "Создание дома"): section types,
// staircase order, numbering, meters. Validated on the client per step and on
// the server as a whole. Pure: shared by the form and the server action.
import { z } from "zod";
import { ENERGY_CLASSES } from "@/lib/registry/ehr";
import { HEATING_TYPES, METER_TYPES, type MeterType } from "@/db/schema/enums";
import {
  generateBuildingLayout,
  type ApartmentSlot,
  type GeneratedStaircase,
  type StaircaseInput,
} from "./layout";
import { buildingRulesSchema, type BuildingRules } from "./rules";

export const SECTION_IDS = ["A", "B", "C", "D", "E", "F"] as const;

const optionalInt = (min: number, max: number) =>
  z.number().int().min(min).max(max).nullable();

const buildingInfoSchema = z.object({
  kuName: z.string().trim().min(1).max(200),
  /** Äriregister code: 8 digits. */
  kuRegCode: z
    .string()
    .trim()
    .regex(/^(\d{8})?$/),
  address: z.string().trim().min(1).max(200),
  builtYear: optionalInt(1800, 2100),
  hasElevator: z.boolean(),
  heatingType: z.enum(HEATING_TYPES).nullable(),
});

/** A section type: all staircases of this type share the typical floor. */
const sectionSchema = z.object({
  id: z.enum(SECTION_IDS),
  floors: z.number().int().min(1).max(30),
  apartmentsPerFloor: z.number().int().min(1).max(12),
});

const staircasePlanSchema = z.object({
  section: z.enum(SECTION_IDS),
  /** Floors without apartments, e.g. [1] for a shop on the ground floor. */
  emptyFloors: z.array(z.number().int().min(1).max(30)),
});

/** Exact apartment values from Ehitisregister (docs/roadmap.md Р4). */
const registrySchema = z.object({
  ehrCode: z.string().regex(/^\d{1,15}$/),
  energyClass: z.enum(ENERGY_CLASSES).nullable(),
  apartments: z
    .array(
      z.object({
        number: z.string().trim().min(1).max(20),
        floor: z.number().int().min(-5).max(100),
        rooms: optionalInt(0, 50),
        areaM2: z.number().positive().max(10_000).nullable(),
      }),
    )
    .max(2000),
});

const numberingSchema = z.object({
  mode: z.enum(["continuous", "per_staircase"]),
  start: z.number().int().min(1).max(9999),
});

export const buildingWizardSchema = z
  .object({
    building: buildingInfoSchema,
    sections: z.array(sectionSchema).min(1).max(SECTION_IDS.length),
    staircases: z.array(staircasePlanSchema).min(1).max(30),
    numbering: numberingSchema,
    meters: z.array(z.enum(METER_TYPES)),
    /** Known apartment count (e.g. from Ehitisregister), for a check only. */
    expectedApartments: optionalInt(1, 2000),
    /** The admin becomes the chairman of the new building. */
    makeMeChairman: z.boolean(),
    /** Filled from the registries ("find in the registries"). */
    registry: registrySchema.nullish(),
  })
  .superRefine((input, ctx) => {
    const ids = new Set(input.sections.map((s) => s.id));
    input.staircases.forEach((s, i) => {
      if (!ids.has(s.section)) {
        ctx.addIssue({
          code: "custom",
          path: ["staircases", i, "section"],
          message: "Unknown section",
        });
      }
    });
  });

export type BuildingWizardInput = z.infer<typeof buildingWizardSchema>;

/** Staircase inputs for generateBuildingLayout, in building order. */
function toStaircaseInputs(
  input: Pick<BuildingWizardInput, "sections" | "staircases">,
): StaircaseInput[] {
  return input.staircases.map((plan) => {
    const section = input.sections.find((s) => s.id === plan.section);
    if (!section) throw new Error(`Unknown section ${plan.section}`);
    const floorLayout = Array.from(
      { length: section.apartmentsPerFloor },
      () => ({}),
    );
    const overrides = plan.emptyFloors
      .filter((f) => f <= section.floors)
      .map((f): [string, ApartmentSlot[]] => [String(f), []]);
    return {
      floors: section.floors,
      floorLayout,
      ...(overrides.length > 0 && {
        floorOverrides: Object.fromEntries(overrides),
      }),
    };
  });
}

/** The building as it will be created: staircases with numbered apartments. */
export function previewBuilding(
  input: Pick<BuildingWizardInput, "sections" | "staircases" | "numbering">,
): GeneratedStaircase[] {
  return generateBuildingLayout(toStaircaseInputs(input), input.numbering);
}

/**
 * The staircases to create: the preview, with exact rooms and areas from the
 * registry for apartments whose number and floor match it.
 */
export function buildingStaircases(
  input: Pick<
    BuildingWizardInput,
    "sections" | "staircases" | "numbering" | "registry"
  >,
): GeneratedStaircase[] {
  const staircases = previewBuilding(input);
  const exact = new Map(
    (input.registry?.apartments ?? []).map((a) => [a.number, a]),
  );
  if (exact.size === 0) return staircases;
  return staircases.map((s) => ({
    ...s,
    apartments: s.apartments.map((a) => {
      const known = exact.get(a.number);
      if (!known || known.floor !== a.floor) return a;
      return {
        ...a,
        rooms: known.rooms ?? a.rooms,
        areaM2: known.areaM2 ?? a.areaM2,
      };
    }),
  }));
}

/** Where a meter of each type usually is (pilot building: bathroom, kitchen). */
const METER_LOCATIONS: Record<MeterType, "kitchen" | "bathroom" | "other"> = {
  cold_water: "bathroom",
  hot_water: "bathroom",
  gas: "kitchen",
  heat: "other",
  electricity: "other",
};

/** Building rules of the new building: defaults plus the wizard's choices. */
export function rulesFromWizard(input: BuildingWizardInput): BuildingRules {
  const defaults = buildingRulesSchema.parse({});
  return {
    ...defaults,
    meterTemplate: input.meters.map((type) => ({
      type,
      location: METER_LOCATIONS[type],
    })),
    faultCategories: input.building.hasElevator
      ? [...defaults.faultCategories.slice(0, -1), "elevator", "other"]
      : defaults.faultCategories,
  };
}
