import { describe, expect, it } from "vitest";
import { defaultBuildingRules, parseBuildingRules } from "./rules";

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
