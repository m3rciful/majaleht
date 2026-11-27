import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dir = path.join(process.cwd(), "drizzle");
const migrations = readdirSync(dir).filter((f) => f.endsWith(".sql"));

describe("migrations", () => {
  // Postgres silently truncates longer names, so the schema snapshot of
  // drizzle-kit and the real database would disagree. Name such constraints
  // explicitly in the schema.
  it.each(migrations)("%s uses identifiers of at most 63 bytes", (file) => {
    const sqlText = readFileSync(path.join(dir, file), "utf8");
    const tooLong = [...sqlText.matchAll(/"([^"]+)"/g)]
      .map((m) => m[1]!)
      .filter((name) => Buffer.byteLength(name) > 63);
    expect(tooLong).toEqual([]);
  });
});
