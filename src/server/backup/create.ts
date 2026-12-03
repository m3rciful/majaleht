// Backup archive (.tar.gz): manifest.json, database.dump (pg_dump custom
// format, without sign-in sessions and one-time links) and storage/ (the
// uploaded files). Restore: src/server/backup/restore.ts, docs/backup.md.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough, type Readable } from "node:stream";
import { BACKUP_FORMAT, migrationTags, type BackupManifest } from "./manifest";
import { finished, pgEnv, run } from "./process";

/** Tables whose rows a backup leaves out: they only let people stay signed in. */
const SKIPPED_TABLE_DATA = ["sessions", "verifications"];

/** e.g. majaleht-backup-2026-12-03-1805.tar.gz (Tallinn time). */
export function backupFileName(date = new Date()): string {
  const stamp = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Tallinn",
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(date)
    .replace(" ", "-")
    .replace(":", "");
  return `majaleht-backup-${stamp}.tar.gz`;
}

export async function createBackup({
  databaseUrl,
  storageDir,
  app,
}: {
  databaseUrl: string;
  storageDir: string;
  app: BackupManifest["app"];
}): Promise<Readable> {
  const work = await mkdtemp(path.join(tmpdir(), "majaleht-backup-"));
  try {
    await run(
      "pg_dump",
      [
        "--format=custom",
        "--no-owner",
        "--no-privileges",
        ...SKIPPED_TABLE_DATA.map((t) => `--exclude-table-data=${t}`),
        "--file",
        path.join(work, "database.dump"),
      ],
      pgEnv(databaseUrl),
    );
    const tags = await migrationTags();
    const manifest: BackupManifest = {
      format: BACKUP_FORMAT,
      createdAt: new Date().toISOString(),
      app,
      migration: tags.at(-1) ?? "",
    };
    await writeFile(
      path.join(work, "manifest.json"),
      JSON.stringify(manifest, null, 2),
    );
    await mkdir(storageDir, { recursive: true });
  } catch (error) {
    await rm(work, { recursive: true, force: true });
    throw error;
  }

  // Streamed: the files are not copied first. "./x" in the storage folder
  // becomes "storage/x"; half-written uploads (*.tmp) are left out.
  const tar = spawn(
    "tar",
    [
      "-cz",
      "-C",
      work,
      "manifest.json",
      "database.dump",
      "-C",
      storageDir,
      "--exclude=*.tmp",
      "--transform=s,^\\./*,storage/,",
      ".",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const out = new PassThrough();
  tar.stdout.pipe(out, { end: false });
  finished(tar, "tar")
    .then(
      () => out.end(),
      // A broken archive must not look complete: abort the download
      (error: unknown) => out.destroy(error as Error),
    )
    .finally(() => rm(work, { recursive: true, force: true }));
  return out;
}
