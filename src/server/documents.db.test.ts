import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { buildings, documentVersions, files } from "@/db/schema";
import { defaultBuildingRules } from "@/lib/building/rules";
import type { DocumentValues, VersionValues } from "@/lib/documents";
import { dbTest as test, expectConstraintError } from "@/test/db";
import { createBuilding, createUser } from "@/test/factories";
import { getBuildingRules, saveBuildingRules } from "./building-rules";
import {
  addDocumentVersion,
  createDocument,
  deleteDocument,
  getDocument,
  getDocumentBuildingId,
  getVersionFile,
  isAllowedCategory,
  listDocumentTitles,
  listDocuments,
  updateDocument,
  type UploadedFile,
} from "./documents";

const values = (overrides: Partial<DocumentValues> = {}): DocumentValues => ({
  title: "Põhikiri",
  category: "statutes",
  visibility: "residents",
  ...overrides,
});

const version = (overrides: Partial<VersionValues> = {}): VersionValues => ({
  documentDate: null,
  note: null,
  ...overrides,
});

let n = 0;
const file = (name = "pohikiri.pdf"): UploadedFile => {
  const id = crypto.randomUUID();
  n++;
  return {
    storageKey: `${id.slice(0, 2)}/${id}`,
    sha256: "0".repeat(64),
    originalName: name,
    mime: "application/pdf",
    sizeBytes: 1000 + n,
  };
};

const ALL = ["residents", "owners", "board"] as const;

describe("documents", () => {
  test("creates a document with its first version", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx, { name: "Chair Person" });
    const f = file();
    const id = await createDocument(
      tx,
      buildingId,
      values(),
      version({ documentDate: "2024-03-12", note: "Adopted" }),
      f,
      user.id,
    );

    expect(await getDocumentBuildingId(tx, id)).toBe(buildingId);
    const doc = await getDocument(tx, buildingId, id, [...ALL]);
    expect(doc).toMatchObject({
      id,
      title: "Põhikiri",
      category: "statutes",
      visibility: "residents",
      current: {
        documentDate: "2024-03-12",
        note: "Adopted",
        uploadedByName: "Chair Person",
        fileName: "pohikiri.pdf",
        mime: "application/pdf",
        sizeBytes: f.sizeBytes,
      },
    });
    expect(doc?.versions).toHaveLength(1);
    expect(await getVersionFile(tx, id, null)).toMatchObject({
      storageKey: f.storageKey,
    });
  });

  test("a new version becomes current, the old one stays", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const first = file("2018.pdf");
    const second = file("2024.pdf");
    const id = await createDocument(
      tx,
      buildingId,
      values(),
      version(),
      first,
      user.id,
    );
    expect(
      await addDocumentVersion(tx, buildingId, id, version(), second, user.id),
    ).toBe(true);

    const doc = await getDocument(tx, buildingId, id, [...ALL]);
    expect(doc?.versions.map((v) => v.fileName)).toEqual([
      "2024.pdf",
      "2018.pdf",
    ]);
    expect(doc?.current.fileName).toBe("2024.pdf");
    expect((await getVersionFile(tx, id, null))?.storageKey).toBe(
      second.storageKey,
    );
    const old = doc!.versions[1]!;
    expect((await getVersionFile(tx, id, old.id))?.storageKey).toBe(
      first.storageKey,
    );

    const [listed] = await listDocuments(tx, buildingId, [...ALL]);
    expect(listed).toMatchObject({ id, versionCount: 2 });
    expect(listed?.current.fileName).toBe("2024.pdf");
  });

  test("a version of another document is not served", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const a = await createDocument(
      tx,
      buildingId,
      values(),
      version(),
      file(),
      user.id,
    );
    const b = await createDocument(
      tx,
      buildingId,
      values({ title: "Kodukord" }),
      version(),
      file(),
      user.id,
    );
    const versionOfB = (await getDocument(tx, buildingId, b, [...ALL]))!.current
      .id;
    expect(await getVersionFile(tx, a, versionOfB)).toBeNull();
  });

  test("lists only the visibilities the reader may see", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    for (const visibility of ALL) {
      await createDocument(
        tx,
        buildingId,
        values({ title: visibility, visibility }),
        version(),
        file(),
        user.id,
      );
    }
    const titles = async (v: (typeof ALL)[number][]) =>
      (await listDocuments(tx, buildingId, v)).map((d) => d.title);

    expect(await titles([...ALL])).toEqual(["board", "owners", "residents"]);
    expect(await titles(["residents", "owners"])).toEqual([
      "owners",
      "residents",
    ]);
    expect(await titles(["residents"])).toEqual(["residents"]);
    expect(await titles([])).toEqual([]);

    const [boardOnly] = await listDocuments(tx, buildingId, ["board"]);
    expect(
      await getDocument(tx, buildingId, boardOnly!.id, ["residents", "owners"]),
    ).toBeNull();
  });

  test("keeps buildings apart", async ({ tx }) => {
    const a = await createBuilding(tx);
    const b = await createBuilding(tx);
    const user = await createUser(tx);
    const id = await createDocument(
      tx,
      a.buildingId,
      values(),
      version(),
      file(),
      user.id,
    );

    expect(await listDocuments(tx, b.buildingId, [...ALL])).toEqual([]);
    expect(await getDocument(tx, b.buildingId, id, [...ALL])).toBeNull();
    expect(await updateDocument(tx, b.buildingId, id, values(), user.id)).toBe(
      false,
    );
    expect(
      await addDocumentVersion(
        tx,
        b.buildingId,
        id,
        version(),
        file(),
        user.id,
      ),
    ).toBe(false);
    expect(await deleteDocument(tx, b.buildingId, id)).toBeNull();
    expect(await getDocument(tx, a.buildingId, id, [...ALL])).not.toBeNull();
  });

  test("edits title, category and visibility", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const id = await createDocument(
      tx,
      buildingId,
      values(),
      version(),
      file(),
      user.id,
    );
    expect(
      await updateDocument(
        tx,
        buildingId,
        id,
        values({
          title: "Protokoll 2025",
          category: "meeting_minutes",
          visibility: "owners",
        }),
        user.id,
      ),
    ).toBe(true);
    expect(await getDocument(tx, buildingId, id, [...ALL])).toMatchObject({
      title: "Protokoll 2025",
      category: "meeting_minutes",
      visibility: "owners",
    });
  });

  test("deletes a document with its versions and files", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const first = file();
    const second = file();
    const id = await createDocument(
      tx,
      buildingId,
      values(),
      version(),
      first,
      user.id,
    );
    await addDocumentVersion(tx, buildingId, id, version(), second, user.id);

    const keys = await deleteDocument(tx, buildingId, id);
    expect(keys?.sort()).toEqual([first.storageKey, second.storageKey].sort());
    expect(await getDocumentBuildingId(tx, id)).toBeNull();
    expect(
      await tx
        .select()
        .from(files)
        .where(eq(files.storageKey, first.storageKey)),
    ).toEqual([]);
    expect(await deleteDocument(tx, buildingId, id)).toBeNull();
  });

  test("a file belongs to one version only", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const id = await createDocument(
      tx,
      buildingId,
      values(),
      version(),
      file(),
      user.id,
    );
    const [row] = await tx
      .select({ fileId: documentVersions.fileId })
      .from(documentVersions)
      .where(eq(documentVersions.documentId, id));
    await expectConstraintError(tx, "document_versions_fileId_unique", (sp) =>
      sp
        .insert(documentVersions)
        .values({ documentId: id, fileId: row!.fileId }),
    );
  });

  test("categories come from the building's rules", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const id = await createDocument(
      tx,
      buildingId,
      values({ category: "budget" }),
      version(),
      file(),
      user.id,
    );
    await saveBuildingRules(
      tx,
      buildingId,
      { ...defaultBuildingRules(), documentCategories: ["statutes", "Lift"] },
      user.id,
    );
    expect(await isAllowedCategory(tx, buildingId, "Lift")).toBe(true);
    expect(await isAllowedCategory(tx, buildingId, "budget")).toBe(false);
    // The document keeps the category it has
    expect(await isAllowedCategory(tx, buildingId, "budget", id)).toBe(true);
    expect(await isAllowedCategory(tx, buildingId, "other", id)).toBe(false);
  });

  test("lists titles with the statutes first", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    for (const [title, category] of [
      ["A minutes", "meeting_minutes"],
      ["Põhikiri", "statutes"],
    ] as const) {
      await createDocument(
        tx,
        buildingId,
        values({ title, category }),
        version(),
        file(),
        user.id,
      );
    }
    expect(
      (await listDocumentTitles(tx, buildingId)).map((d) => d.title),
    ).toEqual(["Põhikiri", "A minutes"]);
  });

  test("deleting the statutes clears the rules' source", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const id = await createDocument(
      tx,
      buildingId,
      values(),
      version(),
      file(),
      user.id,
    );
    await saveBuildingRules(
      tx,
      buildingId,
      {
        ...defaultBuildingRules(),
        readingsDeadlineDay: 25,
        rulesSourceDocumentId: id,
      },
      user.id,
    );
    await deleteDocument(tx, buildingId, id);
    expect(await getBuildingRules(tx, buildingId)).toMatchObject({
      readingsDeadlineDay: 25,
      rulesSourceDocumentId: null,
    });
  });

  test("deleting the building removes its documents and files", async ({
    tx,
  }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    const f = file();
    await createDocument(tx, buildingId, values(), version(), f, user.id);
    await tx.delete(buildings).where(eq(buildings.id, buildingId));
    expect(
      await tx.select().from(files).where(eq(files.storageKey, f.storageKey)),
    ).toEqual([]);
  });
});
