import { describe, expect, it } from "vitest";
import { isValidSetupToken } from "./setup";

describe("isValidSetupToken", () => {
  it("accepts only the exact token", () => {
    expect(isValidSetupToken("s3cret-token", "s3cret-token")).toBe(true);
    expect(isValidSetupToken("s3cret-tokeN", "s3cret-token")).toBe(false);
    expect(isValidSetupToken("s3cret", "s3cret-token")).toBe(false);
  });

  it("refuses everything when SETUP_TOKEN is not configured", () => {
    expect(isValidSetupToken("anything", undefined)).toBe(false);
    expect(isValidSetupToken("", "")).toBe(false);
    expect(isValidSetupToken(undefined, "s3cret-token")).toBe(false);
  });
});
