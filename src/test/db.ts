// Fixtures for the `db` test project (`*.db.test.ts`), real Postgres `ku_test`.
// Every test gets `tx`: a transaction that is rolled back afterwards, so tests
// do not see each other's data and can run in parallel.
import { TransactionRollbackError } from "drizzle-orm";
import { expect, test } from "vitest";
import { createDb, type Db, type Tx } from "@/db/client";
import { TEST_DATABASE_URL } from "./db-url";

export const dbTest = test.extend<{
  $worker: { db: Db };
  $test: { tx: Tx };
}>({
  db: [
    async ({}, use) => {
      const { db, close } = createDb(TEST_DATABASE_URL, { max: 2 });
      await use(db);
      await close();
    },
    { scope: "worker" },
  ],
  tx: async ({ db }, use) => {
    await db
      .transaction(async (tx) => {
        await use(tx);
        tx.rollback();
      })
      .catch((error: unknown) => {
        if (!(error instanceof TransactionRollbackError)) throw error;
      });
  },
});

/**
 * Expects `fn` to fail on the database constraint `constraint`. Runs it in a
 * savepoint, so the test transaction stays usable afterwards.
 */
export async function expectConstraintError(
  tx: Tx,
  constraint: string,
  fn: (sp: Tx) => Promise<unknown>,
): Promise<void> {
  const error = await tx.transaction(fn).then(
    () => null,
    (e: unknown) => e,
  );
  expect(error, `expected a violation of ${constraint}`).not.toBeNull();
  expect(constraintName(error)).toBe(constraint);
}

/** Postgres constraint name from a driver error (wrapped by Drizzle or not). */
function constraintName(error: unknown): string | undefined {
  const pick = (e: unknown) =>
    (e as { constraint_name?: string } | undefined)?.constraint_name;
  return pick(error) ?? pick((error as { cause?: unknown })?.cause);
}
