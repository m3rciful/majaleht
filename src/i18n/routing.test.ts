import { describe, expect, it } from "vitest";
import { LOCALES } from "@/db/schema/enums";
import { routing } from "./routing";

describe("locales", () => {
  it("UI languages match the users.locale enum in the database", () => {
    expect([...routing.locales].sort()).toEqual([...LOCALES].sort());
  });

  it("English is the default", () => {
    expect(routing.defaultLocale).toBe("en");
    expect(routing.locales[0]).toBe("en");
  });
});
