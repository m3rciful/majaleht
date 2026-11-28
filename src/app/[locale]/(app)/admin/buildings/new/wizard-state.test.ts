import { describe, expect, it } from "vitest";
import { draftFromRegistry } from "@/lib/building/registry-draft";
import { parseEhrBuilding } from "@/lib/registry/ehr";
import ehr from "@/lib/registry/fixtures/ehr-102011470.json";
import {
  applyRegistryDraft,
  initialWizardState,
  invalidPaths,
  nextSectionId,
  toWizardInput,
  type WizardState,
} from "./wizard-state";

const filled: WizardState = {
  ...initialWizardState,
  info: {
    ...initialWizardState.info,
    kuName: "Pargi 2 KÜ",
    address: "Pargi 2, Tartu",
  },
};

describe("building wizard state", () => {
  it("parses numbers and lists", () => {
    const input = toWizardInput({
      ...filled,
      info: { ...filled.info, builtYear: "1986", heatingType: "central" },
      staircases: [{ section: "A", emptyFloors: "1, 2" }],
      expected: "",
    });
    expect(input.building.builtYear).toBe(1986);
    expect(input.building.heatingType).toBe("central");
    expect(input.staircases[0]?.emptyFloors).toEqual([1, 2]);
    expect(input.expectedApartments).toBeNull();
  });

  it("reports errors only for the requested steps", () => {
    const state: WizardState = {
      ...initialWizardState, // name and address empty
      sections: [{ id: "A", floors: "0", perFloor: "x" }],
    };
    expect(invalidPaths(state, ["info"]).sort()).toEqual([
      "building.address",
      "building.kuName",
    ]);
    expect(invalidPaths(state, ["sections"]).sort()).toEqual([
      "sections.0.apartmentsPerFloor",
      "sections.0.floors",
    ]);
    expect(invalidPaths(filled, ["info", "sections", "staircases"])).toEqual(
      [],
    );
  });

  it("flags a staircase whose section type was removed", () => {
    const state: WizardState = {
      ...filled,
      staircases: [{ section: "B", emptyFloors: "" }],
    };
    expect(invalidPaths(state, ["staircases"])).toEqual([
      "staircases.0.section",
    ]);
  });

  it("finds the next free section id", () => {
    expect(nextSectionId(filled)).toBe("B");
  });
});

describe("applyRegistryDraft", () => {
  const draft = draftFromRegistry(parseEhrBuilding(ehr), null, "2026-11-28");
  const ku = { name: "Ahtme mnt 35 KÜ", regCode: "80015524" };

  it("fills every step and gives a valid wizard input", () => {
    const state = applyRegistryDraft(initialWizardState, draft, ku);
    expect(state.info).toEqual({
      kuName: "Ahtme mnt 35 KÜ",
      kuRegCode: "80015524",
      address: "Ahtme mnt 35, Kohtla-Järve linn",
      builtYear: "1986",
      hasElevator: false,
      heatingType: "central",
    });
    expect(state.sections).toEqual([
      { id: "A", floors: "5", perFloor: "3" },
      { id: "B", floors: "5", perFloor: "2" },
    ]);
    expect(state.staircases.map((s) => s.section).join("")).toBe("ABABA");
    expect(state.expected).toBe("65");
    expect(state.registry).toMatchObject({
      ehrCode: "102011470",
      floors: 5,
      energyClass: "E",
    });
    expect(state.registry?.apartments).toHaveLength(65);
    // Meters and the chairman choice are untouched
    expect(state.meters).toEqual(initialWizardState.meters);
    expect(
      invalidPaths(state, ["info", "sections", "staircases", "numbering"]),
    ).toEqual([]);
  });

  it("keeps the typed KÜ and structure when the registry has none", () => {
    const typed: WizardState = {
      ...filled,
      sections: [{ id: "A", floors: "9", perFloor: "4" }],
    };
    const state = applyRegistryDraft(
      typed,
      { ...draft, structure: null, expectedApartments: null },
      null,
    );
    expect(state.info.kuName).toBe("Pargi 2 KÜ");
    expect(state.info.address).toBe("Ahtme mnt 35, Kohtla-Järve linn");
    expect(state.sections).toEqual(typed.sections);
    expect(state.expected).toBe("");
  });
});
