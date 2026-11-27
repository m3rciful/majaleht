// Computes apartments (numbers, floors, positions) from a staircase layout.
// Used by the seed and by the building wizard (docs/data-model.md,
// "Создание дома"). Pure function: no database access.

/** One apartment on a typical floor; rooms and area are optional. */
export type ApartmentSlot = { rooms?: number; area?: number };

export type StaircaseInput = {
  floors: number;
  /** Typical floor, left to right. */
  floorLayout: ApartmentSlot[];
  /** Floors (1-based, as string keys) with another layout; `[]` = no apartments. */
  floorOverrides?: Record<string, ApartmentSlot[]>;
};

export type Numbering = {
  /** `continuous`: through the whole building; `per_staircase`: each from `start`. */
  mode: "continuous" | "per_staircase";
  start?: number;
};

type GeneratedApartment = {
  number: string;
  floor: number;
  /** 1-based, left to right. */
  position: number;
  rooms: number | null;
  areaM2: number | null;
};

export type GeneratedStaircase = {
  /** 1-based, in input order. */
  number: number;
  floors: number;
  floorLayout: ApartmentSlot[];
  floorOverrides: Record<string, ApartmentSlot[]> | null;
  firstApartmentNumber: number;
  apartments: GeneratedApartment[];
};

/**
 * Numbers apartments bottom-up, left to right on each floor.
 * Throws on invalid input (non-positive floors, overrides outside the
 * staircase, negative start number).
 */
export function generateBuildingLayout(
  staircases: StaircaseInput[],
  numbering: Numbering = { mode: "continuous" },
): GeneratedStaircase[] {
  const start = numbering.start ?? 1;
  if (!Number.isInteger(start) || start < 0) {
    throw new Error(`Invalid start number: ${start}`);
  }

  let next = start;
  return staircases.map((input, index) => {
    validateStaircase(input, index + 1);
    if (numbering.mode === "per_staircase") next = start;

    const firstApartmentNumber = next;
    const apartments: GeneratedApartment[] = [];
    for (let floor = 1; floor <= input.floors; floor++) {
      const layout = input.floorOverrides?.[String(floor)] ?? input.floorLayout;
      layout.forEach((slot, i) => {
        apartments.push({
          number: String(next++),
          floor,
          position: i + 1,
          rooms: slot.rooms ?? null,
          areaM2: slot.area ?? null,
        });
      });
    }

    return {
      number: index + 1,
      floors: input.floors,
      floorLayout: input.floorLayout,
      floorOverrides: input.floorOverrides ?? null,
      firstApartmentNumber,
      apartments,
    };
  });
}

function validateStaircase(input: StaircaseInput, number: number): void {
  if (!Number.isInteger(input.floors) || input.floors < 1) {
    throw new Error(`Staircase ${number}: floors must be a positive integer`);
  }
  for (const key of Object.keys(input.floorOverrides ?? {})) {
    const floor = Number(key);
    if (!Number.isInteger(floor) || floor < 1 || floor > input.floors) {
      throw new Error(
        `Staircase ${number}: override for floor "${key}" is outside 1–${input.floors}`,
      );
    }
  }
}
