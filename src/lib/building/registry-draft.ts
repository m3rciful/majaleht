// Building wizard answers from the registries (docs/roadmap.md Р4): staircases
// are inferred from the apartments' entrance floors, grouped into section
// types, and checked against the wizard's own numbering. Pure.
import type { EhrApartment, EhrBuilding } from "@/lib/registry/ehr";
import {
  previewBuilding,
  SECTION_IDS,
  type BuildingWizardInput,
} from "./wizard";

type DraftWarning =
  | { code: "noApartments" }
  | { code: "tooManySections"; sections: number }
  /** A floor with another number of apartments than the staircase's typical floor. */
  | {
      code: "unevenFloor";
      staircase: number;
      floor: number;
      apartments: number;
      typical: number;
    }
  /** Apartments the wizard would number or place differently than EHR. */
  | { code: "numberingMismatch"; numbers: string[] }
  /** Energy labels are valid for 10 years. */
  | { code: "energyLabelExpired"; issuedOn: string };

type Structure = Pick<
  BuildingWizardInput,
  "sections" | "staircases" | "numbering"
>;

export type RegistryDraft = {
  building: BuildingWizardInput["building"];
  /** null: the structure cannot be described by the wizard, enter it by hand. */
  structure: Structure | null;
  expectedApartments: number | null;
  /** Exact values from EHR, applied by number when the building is created. */
  apartments: EhrApartment[];
  ehrCode: string;
  floors: number | null;
  energyClass: string | null;
  warnings: DraftWarning[];
};

/**
 * Splits apartments (sorted by number) into staircases: numbering goes bottom
 * up, so a new staircase starts where the entrance floor goes down again.
 */
export function inferStaircases(apartments: EhrApartment[]): EhrApartment[][] {
  const staircases: EhrApartment[][] = [];
  let current: EhrApartment[] = [];
  for (const apartment of apartments) {
    const previous = current.at(-1);
    if (previous && apartment.floor < previous.floor) {
      staircases.push(current);
      current = [];
    }
    current.push(apartment);
  }
  if (current.length > 0) staircases.push(current);
  return staircases;
}

type StaircaseShape = {
  floors: number;
  apartmentsPerFloor: number;
  emptyFloors: number[];
  uneven: { floor: number; apartments: number }[];
};

function staircaseShape(apartments: EhrApartment[]): StaircaseShape {
  const perFloor = new Map<number, number>();
  for (const a of apartments) {
    perFloor.set(a.floor, (perFloor.get(a.floor) ?? 0) + 1);
  }
  const floors = Math.max(1, ...perFloor.keys());
  // The most frequent count; on a tie the larger one
  const frequency = new Map<number, number>();
  for (const count of perFloor.values()) {
    frequency.set(count, (frequency.get(count) ?? 0) + 1);
  }
  const [apartmentsPerFloor = 1] = [...frequency.entries()]
    .sort(([a, fa], [b, fb]) => fb - fa || b - a)
    .map(([count]) => count);

  const emptyFloors: number[] = [];
  const uneven: StaircaseShape["uneven"] = [];
  for (let floor = 1; floor <= floors; floor++) {
    const count = perFloor.get(floor) ?? 0;
    if (count === 0) emptyFloors.push(floor);
    else if (count !== apartmentsPerFloor) {
      uneven.push({ floor, apartments: count });
    }
  }
  return { floors, apartmentsPerFloor, emptyFloors, uneven };
}

/** Numbers where the wizard's layout and EHR disagree (number or floor). */
function numberingMismatch(
  structure: Structure,
  apartments: EhrApartment[],
): string[] {
  const generated = new Map(
    previewBuilding(structure)
      .flatMap((s) => s.apartments)
      .map((a) => [a.number, a.floor]),
  );
  const differing = new Set<string>();
  for (const a of apartments) {
    if (generated.get(a.number) !== a.floor) differing.add(a.number);
    generated.delete(a.number);
  }
  for (const number of generated.keys()) differing.add(number);
  return [...differing];
}

function inferStructure(
  apartments: EhrApartment[],
  warnings: DraftWarning[],
): Structure | null {
  const shapes = inferStaircases(apartments).map(staircaseShape);
  const sectionKeys: string[] = [];
  const keyOf = (s: StaircaseShape) => `${s.floors}x${s.apartmentsPerFloor}`;
  for (const shape of shapes) {
    if (!sectionKeys.includes(keyOf(shape))) sectionKeys.push(keyOf(shape));
  }
  if (sectionKeys.length > SECTION_IDS.length) {
    warnings.push({ code: "tooManySections", sections: sectionKeys.length });
    return null;
  }

  shapes.forEach((shape, i) => {
    for (const u of shape.uneven) {
      warnings.push({
        code: "unevenFloor",
        staircase: i + 1,
        floor: u.floor,
        apartments: u.apartments,
        typical: shape.apartmentsPerFloor,
      });
    }
  });

  const idOf = (shape: StaircaseShape) => {
    const id = SECTION_IDS[sectionKeys.indexOf(keyOf(shape))];
    if (!id) throw new Error("Section index out of range");
    return id;
  };
  const sections = sectionKeys.map((key) => {
    const shape = shapes.find((s) => keyOf(s) === key);
    if (!shape) throw new Error(`No staircase for section ${key}`);
    return {
      id: idOf(shape),
      floors: shape.floors,
      apartmentsPerFloor: shape.apartmentsPerFloor,
    };
  });
  const first = parseInt(apartments[0]?.number ?? "", 10);

  const structure: Structure = {
    sections,
    staircases: shapes.map((shape) => ({
      section: idOf(shape),
      emptyFloors: shape.emptyFloors,
    })),
    numbering: {
      mode: "continuous",
      start: Number.isInteger(first) && first >= 1 ? first : 1,
    },
  };
  const mismatch = numberingMismatch(structure, apartments);
  if (mismatch.length > 0) {
    warnings.push({ code: "numberingMismatch", numbers: mismatch });
  }
  return structure;
}

const yearOrNull = (year: number | null) =>
  year !== null && Number.isInteger(year) && year >= 1800 && year <= 2100
    ? year
    : null;

/** `today`: YYYY-MM-DD, for the energy label check. */
export function draftFromRegistry(
  ehr: EhrBuilding,
  ku: { name: string; regCode: string } | null,
  today: string,
): RegistryDraft {
  const warnings: DraftWarning[] = [];
  if (ehr.apartments.length === 0) warnings.push({ code: "noApartments" });

  const label = ehr.energyLabel;
  if (label?.issuedOn) {
    const year = Number(label.issuedOn.slice(0, 4));
    if (`${year + 10}${label.issuedOn.slice(4)}` <= today) {
      warnings.push({ code: "energyLabelExpired", issuedOn: label.issuedOn });
    }
  }

  return {
    building: {
      kuName: ku?.name ?? "",
      kuRegCode: ku?.regCode ?? "",
      address: ehr.address,
      builtYear: yearOrNull(ehr.builtYear),
      hasElevator: ehr.hasElevator ?? false,
      heatingType: ehr.heatingType,
    },
    structure:
      ehr.apartments.length > 0
        ? inferStructure(ehr.apartments, warnings)
        : null,
    expectedApartments: ehr.apartments.length || null,
    apartments: ehr.apartments,
    ehrCode: ehr.ehrCode,
    floors: ehr.floors,
    energyClass: label?.energyClass ?? null,
    warnings,
  };
}
