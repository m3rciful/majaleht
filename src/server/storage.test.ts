import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteStoredFiles, openStoredFile, storeFile } from "./storage";

describe("storage", () => {
  let dir: string;
  const saved = process.env.STORAGE_DIR;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "majaleht-storage-"));
    process.env.STORAGE_DIR = dir;
  });

  afterEach(async () => {
    process.env.STORAGE_DIR = saved;
    await rm(dir, { recursive: true, force: true });
  });

  it("stores, reads and deletes a file", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7 test");
    const { storageKey, sha256 } = await storeFile(bytes);

    expect(storageKey).toMatch(/^[0-9a-f]{2}\/[0-9a-f-]{36}$/);
    expect(sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(await readFile(path.join(dir, storageKey), "utf8")).toBe(
      "%PDF-1.7 test",
    );
    // No temporary file left behind
    expect(await readdir(path.join(dir, storageKey.slice(0, 2)))).toEqual([
      storageKey.slice(3),
    ]);

    const stream = await openStoredFile(storageKey);
    expect(await new Response(stream).text()).toBe("%PDF-1.7 test");

    await deleteStoredFiles([storageKey]);
    expect(await openStoredFile(storageKey)).toBeNull();
    // Deleting again is fine
    await deleteStoredFiles([storageKey]);
  });

  it("refuses keys that could leave the storage folder", async () => {
    await expect(openStoredFile("../etc/passwd")).rejects.toThrow(
      "Bad storage key",
    );
    await expect(deleteStoredFiles(["ab/../../x"])).rejects.toThrow(
      "Bad storage key",
    );
  });
});
