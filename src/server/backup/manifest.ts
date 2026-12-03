// manifest.json in a backup archive: what made it and which schema it has.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

/** Changes when the archive layout changes. */
export const BACKUP_FORMAT = 1;

export const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  createdAt: z.iso.datetime({ offset: true }),
  app: z.object({ version: z.string(), commit: z.string().nullable() }),
  /** Tag of the last migration of the database (drizzle/meta/_journal.json). */
  migration: z.string().min(1),
});
export type BackupManifest = z.infer<typeof manifestSchema>;

/** Migration tags of this checkout or image, oldest first. */
export async function migrationTags(): Promise<string[]> {
  const journal = JSON.parse(
    await readFile(
      path.join(
        /*turbopackIgnore: true*/ process.cwd(),
        "drizzle/meta/_journal.json",
      ),
      "utf8",
    ),
  ) as { entries: { tag: string }[] };
  return journal.entries.map((e) => e.tag);
}

/**
 * Why a backup cannot be restored with this code, or null. The backup's
 * last migration must be known here; newer local migrations are applied
 * after the restore.
 */
export function restoreProblem(
  manifest: BackupManifest,
  tags: string[],
): string | null {
  if (!tags.includes(manifest.migration)) {
    return `The backup has migration ${manifest.migration}, which this checkout does not know: update it first (git pull).`;
  }
  return null;
}
