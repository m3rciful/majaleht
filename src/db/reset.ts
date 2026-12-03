import { sql } from "drizzle-orm";
import { createDb } from "./client";
import { runMigrations } from "./migrate";

/**
 * Drops all data and recreates the schema from migrations. Dev and test
 * databases only: refuses in production and on non-local hosts.
 */
export async function resetDatabase(url = process.env.DATABASE_URL) {
  assertLocalDatabase(url);
  const { db, close } = createDb(url, { max: 1 });
  try {
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`create schema public`);
  } finally {
    await close();
  }
  await runMigrations(url);
}

/** Dev and test databases only: refuses in production and on other hosts. */
// Hosts of the dev container (db) and CI (localhost)
const LOCAL_HOSTS = new Set(["db", "localhost", "127.0.0.1"]);

export function assertLocalDatabase(
  url: string | undefined,
): asserts url is string {
  if (!url) throw new Error("DATABASE_URL is not set");
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to reset a database with NODE_ENV=production");
  }
  const { hostname } = new URL(url);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`Refusing to reset a database on host "${hostname}"`);
  }
}
