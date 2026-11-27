import { describe, expect, it } from "vitest";
import {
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
