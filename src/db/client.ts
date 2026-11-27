import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
/** A transaction from `db.transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Data functions take this, so tests can pass a rolled-back transaction. */
export type DbOrTx = Db | Tx;

export type DbConnection = { db: Db; close: () => Promise<void> };

/** Opens a new connection pool. Scripts and tests close it when done. */
export function createDb(
  url = process.env.DATABASE_URL,
  options: postgres.Options<Record<string, never>> = {},
): DbConnection {
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: 10, onnotice: () => {}, ...options });
  return {
    db: drizzle(client, { schema, casing: "snake_case" }),
    close: () => client.end(),
  };
}

// One pool per server process. Kept on globalThis so that hot reload in
// `next dev` does not open a new pool on every change.
const globalForDb = globalThis as { __kuDb?: DbConnection };

/**
 * Shared database of the app. Connects lazily, on first use.
 * @public Entry point for app code (auth, server actions).
 */
export function getDb(): Db {
  globalForDb.__kuDb ??= createDb();
  return globalForDb.__kuDb.db;
}
