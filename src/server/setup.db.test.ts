import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { users } from "@/db/schema";
import { dbTest as test } from "@/test/db";
import { createUser } from "@/test/factories";
import { createFirstAdmin, isSetupOpen, SetupClosedError } from "./setup";

describe("first run setup", () => {
  test("is open without a system admin and closes after it", async ({ tx }) => {
    expect(await isSetupOpen(tx)).toBe(true);
    const admin = await createFirstAdmin(tx, {
      name: " Mari Tamm ",
      email: "Mari@Example.TEST",
      locale: "et",
    });

    const [row] = await tx.select().from(users).where(eq(users.id, admin.id));
    expect(row).toMatchObject({
      name: "Mari Tamm",
      email: "mari@example.test",
      locale: "et",
      isSystemAdmin: true,
    });
    expect(await isSetupOpen(tx)).toBe(false);
  });

  test("refuses a second admin", async ({ tx }) => {
    await createFirstAdmin(tx, {
      name: "First",
      email: "first@example.test",
      locale: "en",
    });
    await expect(
      createFirstAdmin(tx, {
        name: "Second",
        email: "second@example.test",
        locale: "en",
      }),
    ).rejects.toBeInstanceOf(SetupClosedError);
  });

  test("promotes an existing user with the same e-mail", async ({ tx }) => {
    const existing = await createUser(tx, {
      email: "chair@example.test",
      isActive: false,
    });
    const admin = await createFirstAdmin(tx, {
      name: "Chair",
      email: "chair@example.test",
      locale: "en",
    });
    expect(admin.id).toBe(existing.id);
    const [row] = await tx.select().from(users).where(eq(users.id, admin.id));
    expect(row).toMatchObject({ isSystemAdmin: true, isActive: true });
  });
});
