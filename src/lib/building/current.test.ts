import { describe, expect, it } from "vitest";
import { pickCurrentBuilding } from "./current";

const a = { id: "a" };
const b = { id: "b" };

describe("pickCurrentBuilding", () => {
  it("returns the chosen building", () => {
    expect(pickCurrentBuilding([a, b], "b")).toBe(b);
  });

  it("falls back to the first building without a valid choice", () => {
    expect(pickCurrentBuilding([a, b], undefined)).toBe(a);
    // e.g. the user lost access to the building in the cookie
    expect(pickCurrentBuilding([a, b], "gone")).toBe(a);
  });

  it("returns null without buildings", () => {
    expect(pickCurrentBuilding([], "a")).toBeNull();
  });
});
