// Loads a backup archive (src/server/backup/create.ts) into a local
// database: for development with a copy of live data. Replaces the whole
// database and the uploaded files; refuses anything but a local database.
// On a server, restore by hand (docs/backup.md).
import { cp, mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { createDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { assertLocalDatabase } from "@/db/reset";
import { anonymizePersonalData, sampleLogins, type Login } from "./anonymize";
import {
  manifestSchema,
  migrationTags,
  restoreProblem,
  type BackupManifest,
} from "./manifest";
import { pgEnv, run } from "./process";

export async function restoreBackup({
  archive,
  databaseUrl,
  storageDir,
  keepPersonalData = false,
}: {
  archive: string;
  databaseUrl: string;
  storageDir: string;
  keepPersonalData?: boolean;
}): Promise<{ manifest: BackupManifest; logins: Login[] }> {
  assertLocalDatabase(databaseUrl);
  const work = await mkdtemp(path.join(tmpdir(), "majaleht-restore-"));
  try {
    await run("tar", ["-xzf", archive, "-C", work, "--no-same-owner"]);
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(path.join(work, "manifest.json"), "utf8")),
    );
    const problem = restoreProblem(manifest, await migrationTags());
    if (problem) throw new Error(problem);

    const { db, close } = createDb(databaseUrl, { max: 1 });
    try {
      await db.execute(sql`drop schema if exists drizzle cascade`);
      await db.execute(sql`drop schema if exists public cascade`);
      await db.execute(sql`create schema public`);
    } finally {
      await close();
    }
    const env = pgEnv(databaseUrl);
    await run(
      "pg_restore",
      [
        "--no-owner",
        "--no-privileges",
        "--exit-on-error",
        "--dbname",
        env.PGDATABASE ?? "",
        path.join(work, "database.dump"),
      ],
      env,
    );
    // Migrations newer than the backup
    await runMigrations(databaseUrl);

    await replaceFolder(storageDir, path.join(work, "storage"));

    const connection = createDb(databaseUrl, { max: 1 });
    try {
      if (!keepPersonalData) await anonymizePersonalData(connection.db);
      return { manifest, logins: await sampleLogins(connection.db) };
    } finally {
      await connection.close();
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Empties `target` (the folder itself stays: it may be a volume). */
async function replaceFolder(target: string, source: string) {
  const entries = await readdir(target).catch(() => []);
  await Promise.all(
    entries.map((e) =>
      rm(path.join(target, e), { recursive: true, force: true }),
    ),
  );
  const hasSource = await stat(source).then(
    (s) => s.isDirectory(),
    () => false,
  );
  if (hasSource) await cp(source, target, { recursive: true });
}
