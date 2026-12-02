import { describe, expect, it } from "vitest";
import {
  applyRulesEdit,
  defaultBuildingRules,
  parseBuildingRules,
  rulesEditSchema,
} from "./rules";

describe("building rules", () => {
  it("defaults follow KrtS and the pilot building", () => {
    const rules = defaultBuildingRules();
    expect(rules.votingRule).toBe("per_apartment");
    expect(rules.readingsDeadlineDay).toBe(28);
    expect(rules.meterTemplate.map((m) => m.type)).toEqual([
      "cold_water",
      "hot_water",
      "gas",
    ]);
    expect(rules.residentDefaultPermissions).toEqual([
      "readings.submit",
      "faults.create",
    ]);
    expect(rules.documentCategories).toContain("statutes");
    expect(rules.rulesSourceDocumentId).toBeNull();
  });

  it("fills in parameters missing in stored rules", () => {
    // Stored before a parameter existed: still valid, new field gets its default
    const rules = parseBuildingRules({ readingsDeadlineDay: 25 });
    expect(rules.readingsDeadlineDay).toBe(25);
    expect(rules.readingsReminderDaysBefore).toBe(3);
    expect(parseBuildingRules(null)).toEqual(defaultBuildingRules());
  });

  it("rejects invalid values", () => {
    expect(() => parseBuildingRules({ readingsDeadlineDay: 32 })).toThrow();
    expect(() => parseBuildingRules({ votingRule: "per_floor" })).toThrow();
    expect(() =>
      parseBuildingRules({ residentDefaultPermissions: ["admin.all"] }),
    ).toThrow();
  });
});

describe("rules edit", () => {
  const input = {
    votingRule: "per_owner",
    maxRepresentedOwners: "",
    readingsDeadlineDay: " 25 ",
    readingsReminderDaysBefore: "2",
    residentDefaultPermissions: ["readings.submit", "readings.submit"],
    faultCategories: ["plumbing", " Parking "],
    documentCategories: ["statutes", " Insurance "],
    rulesSourceDocumentId: null,
  };

  it("turns the typed values into rules and keeps the other parameters", () => {
    const current = {
      ...defaultBuildingRules(),
      meterTemplate: [{ type: "heat" as const, location: null }],
    };
    const rules = applyRulesEdit(current, rulesEditSchema.parse(input));
    expect(rules).toEqual({
      ...current,
      votingRule: "per_owner",
      maxRepresentedOwners: null,
      readingsDeadlineDay: 25,
      readingsReminderDaysBefore: 2,
      residentDefaultPermissions: ["readings.submit"],
      faultCategories: ["plumbing", "Parking"],
      documentCategories: ["statutes", "Insurance"],
    });
  });

  it("reports invalid fields", () => {
    const paths = (patch: object) => {
      const r = rulesEditSchema.safeParse({ ...input, ...patch });
      return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
    };
    expect(paths({ readingsDeadlineDay: "" })).toEqual(["readingsDeadlineDay"]);
    expect(paths({ readingsDeadlineDay: "32" })).toEqual([
      "readingsDeadlineDay",
    ]);
    expect(paths({ readingsReminderDaysBefore: "-1" })).toEqual([
      "readingsReminderDaysBefore",
    ]);
    expect(paths({ maxRepresentedOwners: "0" })).toEqual([
      "maxRepresentedOwners",
    ]);
    expect(paths({ faultCategories: [] })).toEqual(["faultCategories"]);
    expect(paths({ faultCategories: ["Lift", "lift "] })).toEqual([
      "faultCategories",
    ]);
    expect(paths({ documentCategories: [] })).toEqual(["documentCategories"]);
    expect(paths({ rulesSourceDocumentId: "statutes.pdf" })).toEqual([
      "rulesSourceDocumentId",
    ]);
  });
});
