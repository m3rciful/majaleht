// First run of a new installation (/setup?token=…): creates the system admin.
// Open only while no system admin exists and only with SETUP_TOKEN from .env.
import { timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { users, type Locale } from "@/db/schema";

/** True while the installation has no system admin yet. */
export async function isSetupOpen(db: DbOrTx): Promise<boolean> {
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isSystemAdmin, true))
    .limit(1);
  return !admin;
}

/**
 * Compares the token from the link with SETUP_TOKEN in constant time.
 * Without SETUP_TOKEN in the environment setup is impossible.
 */
export function isValidSetupToken(
  given: string | undefined,
  expected = process.env.SETUP_TOKEN,
): boolean {
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export class SetupClosedError extends Error {
  constructor() {
    super("Setup is closed: a system admin exists");
  }
}

/**
 * Creates the first system admin, or promotes an existing user with this
 * e-mail. Serialized with an advisory lock, so two parallel requests cannot
 * both succeed.
 */
export async function createFirstAdmin(
  db: DbOrTx,
  input: { name: string; email: string; locale: Locale },
): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7351000002)`);
    if (!(await isSetupOpen(tx))) throw new SetupClosedError();

    const email = input.email.trim().toLowerCase();
    const [user] = await tx
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        name: input.name.trim(),
        email,
        locale: input.locale,
        isSystemAdmin: true,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: { isSystemAdmin: true, isActive: true },
      })
      .returning({ id: users.id });
    return user!;
  });
}
