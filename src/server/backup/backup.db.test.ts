// Backup and restore end to end, with pg_dump / pg_restore 17 and tar, in two
// databases made for this test (ku_test itself is not touched).
import { execFileSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { TEST_DATABASE_URL } from "@/test/db-url";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import { saveBuildingCredential } from "../building-credentials";
import { backupFileName, createBackup } from "./create";
import { restoreBackup } from "./restore";

const suffix = crypto.randomUUID().slice(0, 8);
const names = {
  from: `ku_backup_from_${suffix}`,
  to: `ku_backup_to_${suffix}`,
};
const urlOf = (name: string) => {
  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${name}`;
  return url.toString();
};

async function admin<T>(
  fn: (db: ReturnType<typeof createDb>["db"]) => Promise<T>,
) {
  const { db, close } = createDb(TEST_DATABASE_URL, { max: 1 });
  try {
    return await fn(db);
  } finally {
    await close();
  }
}

let work = "";
const KEY = `ab/${"ab".padEnd(8, "0")}-0000-4000-8000-000000000000`;

beforeAll(async () => {
  work = await mkdtemp(path.join(tmpdir(), "majaleht-backup-test-"));
  await admin(async (db) => {
    await db.execute(sql.raw(`create database ${names.from}`));
    await db.execute(sql.raw(`create database ${names.to}`));
  });
  await runMigrations(urlOf(names.from));
}, 60_000);

afterAll(async () => {
  await admin(async (db) => {
    await db.execute(sql.raw(`drop database if exists ${names.from}`));
    await db.execute(sql.raw(`drop database if exists ${names.to}`));
  });
  await rm(work, { recursive: true, force: true });
});

describe("backup", () => {
  it("names the file by the Tallinn time", () => {
    expect(backupFileName(new Date("2026-12-03T16:05:00Z"))).toBe(
      "majaleht-backup-2026-12-03-1805.tar.gz",
    );
  });

  it("is restored into another database, without personal data", async () => {
    // Live data
    const source = createDb(urlOf(names.from), { max: 1 });
    try {
      const { buildingId, apartments } = await createBuilding(source.db);
      const chair = await createUser(source.db, {
        name: "Mari Maasikas",
        email: "mari@example.ee",
        phone: "+372 5555 5555",
      });
      await addBuildingRole(source.db, {
        buildingId,
        userId: chair.id,
        role: "chairman",
      });
      await addMember(source.db, {
        apartmentId: apartments[0]!.id,
        relation: "owner",
      });
      await source.db.execute(sql`
        insert into sessions (id, user_id, token, expires_at)
        values ('s1', ${chair.id}, 'secret-token', now() + interval '1 day')`);
      await saveBuildingCredential(
        source.db,
        buildingId,
        "rik",
        { login: "rik-user", secret: "rik-password" },
        chair.id,
      );
    } finally {
      await source.close();
    }
    const storage = path.join(work, "storage-live");
    await mkdir(path.join(storage, "ab"), { recursive: true });
    await writeFile(path.join(storage, KEY), "document bytes");
    await writeFile(path.join(storage, `${KEY}.tmp`), "half written");

    // Backup
    const archive = path.join(work, "backup.tar.gz");
    await pipeline(
      await createBackup({
        databaseUrl: urlOf(names.from),
        storageDir: storage,
        app: { version: "0.1.0", commit: "abc1234" },
      }),
      createWriteStream(archive),
    );
    const members = execFileSync("tar", ["-tzf", archive], {
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);
    expect(members).toEqual(
      expect.arrayContaining([
        "manifest.json",
        "database.dump",
        `storage/${KEY}`,
      ]),
    );
    expect(members.some((m) => m.endsWith(".tmp"))).toBe(false);

    // Restore over a local copy with other files
    const local = path.join(work, "storage-local");
    await mkdir(local, { recursive: true });
    await writeFile(path.join(local, "old-file"), "old");
    const { manifest, logins } = await restoreBackup({
      archive,
      databaseUrl: urlOf(names.to),
      storageDir: local,
    });
    expect(manifest).toMatchObject({
      format: 1,
      app: { version: "0.1.0", commit: "abc1234" },
    });
    expect(await readFile(path.join(local, KEY), "utf8")).toBe(
      "document bytes",
    );
    await expect(readFile(path.join(local, "old-file"))).rejects.toThrow();

    const target = createDb(urlOf(names.to), { max: 1 });
    try {
      const people = await target.db.execute<{
        name: string;
        email: string;
        phone: string | null;
      }>(sql`select name, email, phone from users order by email`);
      expect(people).toHaveLength(2);
      for (const p of people) {
        expect(p.email).toMatch(/^person-\d+@example\.test$/);
        expect(p.name).toMatch(/^Person \d+$/);
        expect(p.phone).toBeNull();
      }
      const [counts] = await target.db.execute<{
        buildings: number;
        sessions: number;
        credentials: number;
      }>(sql`select
        (select count(*)::int from buildings) as buildings,
        (select count(*)::int from sessions) as sessions,
        (select count(*)::int from building_credentials) as credentials`);
      expect(counts).toEqual({ buildings: 1, sessions: 0, credentials: 0 });
    } finally {
      await target.close();
    }
    expect(logins.map((l) => l.role)).toEqual(
      expect.arrayContaining(["chairman", "owner"]),
    );

    // On request the people stay as they are
    await restoreBackup({
      archive,
      databaseUrl: urlOf(names.to),
      storageDir: local,
      keepPersonalData: true,
    });
    const again = createDb(urlOf(names.to), { max: 1 });
    try {
      const [mari] = await again.db.execute<{ email: string }>(
        sql`select email from users where name = 'Mari Maasikas'`,
      );
      expect(mari?.email).toBe("mari@example.ee");
    } finally {
      await again.close();
    }
  }, 60_000);
});
