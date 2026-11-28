// Uploaded files on disk, under STORAGE_DIR (dev: the `storage` volume;
// production: the `files` volume in compose.yaml). A file is written once
// under a random key and never changed; the database row (`files`) says
// what it is. Only server code reads these paths.
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

// The ignore comments: the folder is known only at run time, so the build
// must not trace it (that would copy the whole project into the output)
function storageDir(): string {
  return path.resolve(
    /*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "storage",
  );
}

/** Keys look like "ab/ab12…-uuid": a random uuid, sharded by its start. */
const KEY = /^[0-9a-f]{2}\/[0-9a-f-]{36}$/;

function pathOf(key: string): string {
  if (!KEY.test(key)) throw new Error("Bad storage key");
  return path.join(/*turbopackIgnore: true*/ storageDir(), key);
}

export type StoredFile = { storageKey: string; sha256: string };

/** Writes the bytes under a new key (via a temporary file, so no half files). */
export async function storeFile(bytes: Uint8Array): Promise<StoredFile> {
  const id = randomUUID();
  const storageKey = `${id.slice(0, 2)}/${id}`;
  const target = pathOf(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.tmp`;
  await writeFile(temp, bytes, { flag: "wx" });
  await rename(temp, target);
  return {
    storageKey,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

/** The file as a web stream, or null if it is missing on disk. */
export async function openStoredFile(
  key: string,
): Promise<ReadableStream<Uint8Array> | null> {
  const file = pathOf(key);
  try {
    await stat(file);
  } catch {
    return null;
  }
  return Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
}

/** Removes files; a missing one is fine. */
export async function deleteStoredFiles(keys: string[]): Promise<void> {
  await Promise.all(keys.map((key) => rm(pathOf(key), { force: true })));
}
