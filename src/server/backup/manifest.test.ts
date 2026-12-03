import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  manifestSchema,
  migrationTags,
  restoreProblem,
} from "./manifest";

const manifest = {
  format: BACKUP_FORMAT,
  createdAt: "2026-12-03T18:00:00.000+02:00",
  app: { version: "0.1.0", commit: "abc1234" },
  migration: "0001_b",
} as const;

describe("backup manifest", () => {
  it("parses a manifest and rejects another format", () => {
    expect(manifestSchema.parse(manifest)).toEqual(manifest);
    expect(manifestSchema.safeParse({ ...manifest, format: 2 }).success).toBe(
      false,
    );
  });

  it("restores only a backup whose migration is known here", () => {
    expect(restoreProblem(manifest, ["0000_a", "0001_b", "0002_c"])).toBe(null);
    expect(restoreProblem(manifest, ["0000_a"])).toMatch(/0001_b.*git pull/);
  });

  it("reads the migrations of this checkout", async () => {
    const tags = await migrationTags();
    expect(tags[0]).toBe("0000_init");
    expect(tags.length).toBeGreaterThan(5);
  });
});
