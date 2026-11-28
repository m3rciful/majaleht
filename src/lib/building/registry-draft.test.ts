import { describe, expect, it } from "vitest";
import { parseEhrBuilding, type EhrApartment } from "@/lib/registry/ehr";
import fixture from "@/lib/registry/fixtures/ehr-102011470.json";
import { draftFromRegistry, inferStaircases } from "./registry-draft";
import { previewBuilding } from "./wizard";

const pilot = parseEhrBuilding(fixture);
const ku = {
  name: "Kohtla-Järve linn, Ahtme mnt 35 korteriühistu",
  regCode: "80015524",
};

/** Apartments numbered from 1: `floors` floors with `perFloor[i]` on floor i+1. */
const staircase = (perFloor: number[], start: number): EhrApartment[] => {
  let n = start;
  return perFloor.flatMap((count, i) =>
    Array.from({ length: count }, () => ({
      number: String(n++),
      floor: i + 1,
      rooms: null,
      areaM2: null,
    })),
  );
};

describe("inferStaircases", () => {
  it("starts a staircase where the entrance floor goes down", () => {
    expect(
      inferStaircases(pilot.apartments).map((s) => [
        s[0]?.number,
        s.at(-1)?.number,
      ]),
    ).toEqual([
      ["1", "15"],
      ["16", "25"],
      ["26", "40"],
      ["41", "50"],
      ["51", "65"],
    ]);
  });
});

describe("draftFromRegistry", () => {
  const draft = draftFromRegistry(pilot, ku, "2026-11-28");

  it("describes the pilot building as sections A and B, A B A B A", () => {
    expect(draft.structure).toEqual({
      sections: [
        { id: "A", floors: 5, apartmentsPerFloor: 3 },
        { id: "B", floors: 5, apartmentsPerFloor: 2 },
      ],
      staircases: ["A", "B", "A", "B", "A"].map((section) => ({
        section,
        emptyFloors: [],
      })),
      numbering: { mode: "continuous", start: 1 },
    });
    expect(draft.expectedApartments).toBe(65);
  });

  it("numbers apartments exactly as EHR, so exact values apply by number", () => {
    if (!draft.structure) throw new Error("no structure");
    const generated = previewBuilding(draft.structure).flatMap((s) =>
      s.apartments.map((a) => [a.number, a.floor]),
    );
    expect(generated).toEqual(draft.apartments.map((a) => [a.number, a.floor]));
    expect(draft.warnings).toEqual([
      // Label from 2009: older than 10 years
      { code: "energyLabelExpired", issuedOn: "2009-02-20" },
    ]);
  });

  it("fills the building answers and keeps registry values", () => {
    expect(draft.building).toEqual({
      kuName: ku.name,
      kuRegCode: "80015524",
      address: "Ahtme mnt 35, Kohtla-Järve linn",
      builtYear: 1986,
      hasElevator: false,
      heatingType: "central",
    });
    expect(draft).toMatchObject({
      ehrCode: "102011470",
      floors: 5,
      energyClass: "E",
    });
    expect(draftFromRegistry(pilot, null, "2026-11-28").building).toMatchObject(
      { kuName: "", kuRegCode: "" },
    );
  });

  it("keeps a fresh energy label without a warning", () => {
    const fresh = {
      ...pilot,
      energyLabel: { energyClass: "C", issuedOn: "2020-05-01" },
    };
    expect(draftFromRegistry(fresh, ku, "2026-11-28").warnings).toEqual([]);
  });

  it("marks floors without apartments as empty (shop on the ground floor)", () => {
    const apartments = [
      ...staircase([0, 3, 3, 3], 1),
      ...staircase([0, 3, 3, 3], 10),
    ];
    const result = draftFromRegistry(
      { ...pilot, apartments, energyLabel: null },
      ku,
      "2026-11-28",
    );
    expect(result.structure?.sections).toEqual([
      { id: "A", floors: 4, apartmentsPerFloor: 3 },
    ]);
    expect(result.structure?.staircases).toEqual([
      { section: "A", emptyFloors: [1] },
      { section: "A", emptyFloors: [1] },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("warns about a floor the wizard cannot describe", () => {
    const apartments = staircase([2, 3, 3, 3], 1);
    const result = draftFromRegistry(
      { ...pilot, apartments, energyLabel: null },
      ku,
      "2026-11-28",
    );
    expect(result.warnings).toEqual([
      {
        code: "unevenFloor",
        staircase: 1,
        floor: 1,
        apartments: 2,
        typical: 3,
      },
      {
        code: "numberingMismatch",
        numbers: ["3", "6", "9", "12"],
      },
    ]);
  });

  it("gives no structure for more section types than the wizard has", () => {
    // Two floors each: on one floor, staircases cannot be told apart
    const apartments = [1, 2, 3, 4, 5, 6, 7].flatMap((perFloor, i) =>
      staircase([perFloor, perFloor], i * 20 + 1),
    );
    const result = draftFromRegistry(
      { ...pilot, apartments, energyLabel: null },
      ku,
      "2026-11-28",
    );
    expect(result.structure).toBeNull();
    expect(result.warnings).toEqual([{ code: "tooManySections", sections: 7 }]);
  });

  it("gives no structure for a building without apartments", () => {
    const result = draftFromRegistry(
      { ...pilot, apartments: [], energyLabel: null },
      null,
      "2026-11-28",
    );
    expect(result.structure).toBeNull();
    expect(result.expectedApartments).toBeNull();
    expect(result.warnings).toEqual([{ code: "noApartments" }]);
  });
});
