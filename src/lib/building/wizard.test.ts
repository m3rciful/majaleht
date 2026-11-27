import { describe, expect, it } from "vitest";
import {
  buildingWizardSchema,
  previewBuilding,
  rulesFromWizard,
  type BuildingWizardInput,
} from "./wizard";

// Ahtme mnt 35: section A (3 per floor), B (2 per floor), 5 floors, A B A B A
const ahtme: BuildingWizardInput = {
  building: {
    kuName: "Kohtla-Järve linn, Ahtme mnt 35 korteriühistu",
    kuRegCode: "80015524",
    address: "Ahtme mnt 35, Kohtla-Järve",
    builtYear: 1986,
    hasElevator: false,
    heatingType: "central",
  },
  sections: [
    { id: "A", floors: 5, apartmentsPerFloor: 3 },
    { id: "B", floors: 5, apartmentsPerFloor: 2 },
  ],
  staircases: ["A", "B", "A", "B", "A"].map((section) => ({
    section: section as "A" | "B",
    emptyFloors: [],
  })),
  numbering: { mode: "continuous", start: 1 },
  meters: ["cold_water", "hot_water", "gas"],
  expectedApartments: 65,
  makeMeChairman: false,
};

describe("building wizard", () => {
  it("previews Ahtme mnt 35 with the real numbering", () => {
    const preview = previewBuilding(ahtme);
    expect(
      preview.map((s) => [
        s.apartments[0]?.number,
        s.apartments.at(-1)?.number,
      ]),
    ).toEqual([
      ["1", "15"],
      ["16", "25"],
      ["26", "40"],
      ["41", "50"],
      ["51", "65"],
    ]);
    expect(buildingWizardSchema.safeParse(ahtme).success).toBe(true);
  });

  it("leaves out floors without apartments", () => {
    const preview = previewBuilding({
      ...ahtme,
      staircases: [{ section: "B", emptyFloors: [1] }],
    });
    expect(preview[0]?.apartments).toHaveLength(8);
    expect(preview[0]?.apartments[0]?.floor).toBe(2);
  });

  it("validates the input", () => {
    const bad = buildingWizardSchema.safeParse({
      ...ahtme,
      building: { ...ahtme.building, kuRegCode: "123", address: " " },
      staircases: [{ section: "C", emptyFloors: [] }],
    });
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(
      expect.arrayContaining([
        "building.kuRegCode",
        "building.address",
        "staircases.0.section",
      ]),
    );
  });

  it("puts the chosen meters and an elevator category into the rules", () => {
    const rules = rulesFromWizard({
      ...ahtme,
      meters: ["cold_water", "electricity"],
      building: { ...ahtme.building, hasElevator: true },
    });
    expect(rules.meterTemplate).toEqual([
      { type: "cold_water", location: "bathroom" },
      { type: "electricity", location: "other" },
    ]);
    expect(rules.faultCategories).toContain("elevator");
    expect(rules.faultCategories.at(-1)).toBe("other");
    expect(rules.readingsDeadlineDay).toBe(28);
  });
});
