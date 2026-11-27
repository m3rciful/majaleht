import { describe, expect } from "vitest";
import { dbTest as test } from "@/test/db";
import { createUser } from "@/test/factories";
import { findLoginRecipient } from "./login";

describe("findLoginRecipient (closed registration)", () => {
  test("finds an active user, ignoring case and spaces", async ({ tx }) => {
    const user = await createUser(tx, { email: "mari.tamm@example.test" });
    expect(await findLoginRecipient(tx, "  Mari.Tamm@Example.TEST ")).toEqual({
      id: user.id,
      locale: "en",
    });
  });

  test("returns nobody for an unknown address", async ({ tx }) => {
    expect(await findLoginRecipient(tx, "stranger@example.test")).toBeNull();
  });

  test("returns nobody for a deactivated user", async ({ tx }) => {
    await createUser(tx, { email: "gone@example.test", isActive: false });
    expect(await findLoginRecipient(tx, "gone@example.test")).toBeNull();
  });
});
