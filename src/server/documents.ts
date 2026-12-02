// Documents of a building (phase 2, step 3). The data functions do not check
// permissions: pages use getDocumentReader, actions use requirePermission.
// What a reader sees is limited by the visibilities they may read
// (readableVisibilities in src/lib/documents.ts).
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  buildingRules,
  documents,
  documentVersions,
  files,
  users,
  type DocumentVisibility,
} from "@/db/schema";
import {
  readableVisibilities,
  type DocumentValues,
  type VersionValues,
} from "@/lib/documents";
import { can } from "@/lib/permissions";
import { getBuildingAccess } from "./access";
import { getBuildingRules } from "./building-rules";
import { getCurrentUser } from "./session";
import type { StoredFile } from "./storage";

/** An uploaded file that passed the checks, ready to be recorded. */
export type UploadedFile = StoredFile & {
  originalName: string;
  mime: string;
  sizeBytes: number;
};

export type DocumentVersion = {
  id: string;
  documentDate: string | null;
  note: string | null;
  createdAt: Date;
  uploadedByName: string | null;
  fileName: string;
  mime: string;
  sizeBytes: number;
};

export type DocumentSummary = {
  id: string;
  title: string;
  category: string;
  visibility: DocumentVisibility;
  /** The newest version. */
  current: DocumentVersion;
  versionCount: number;
};

export type DocumentDetails = Omit<DocumentSummary, "versionCount"> & {
  /** Newest first; the first one is `current`. */
  versions: DocumentVersion[];
};

const versionColumns = {
  id: documentVersions.id,
  documentId: documentVersions.documentId,
  documentDate: documentVersions.documentDate,
  note: documentVersions.note,
  createdAt: documentVersions.createdAt,
  uploadedByName: users.name,
  fileName: files.originalName,
  mime: files.mime,
  sizeBytes: files.sizeBytes,
};

/** Versions of the documents, newest first, grouped by document. */
async function versionsOf(
  db: DbOrTx,
  documentIds: string[],
): Promise<Map<string, DocumentVersion[]>> {
  const byDocument = new Map<string, DocumentVersion[]>();
  if (documentIds.length === 0) return byDocument;
  const rows = await db
    .select(versionColumns)
    .from(documentVersions)
    .innerJoin(files, eq(files.id, documentVersions.fileId))
    .leftJoin(users, eq(users.id, documentVersions.uploadedBy))
    .where(inArray(documentVersions.documentId, documentIds))
    .orderBy(desc(documentVersions.createdAt), desc(documentVersions.id));
  for (const { documentId, ...version } of rows) {
    const list = byDocument.get(documentId) ?? [];
    list.push(version);
    byDocument.set(documentId, list);
  }
  return byDocument;
}

const documentColumns = {
  id: documents.id,
  title: documents.title,
  category: documents.category,
  visibility: documents.visibility,
};

/** Documents the reader may see, by title (the page groups them). */
export async function listDocuments(
  db: DbOrTx,
  buildingId: string,
  visibilities: DocumentVisibility[],
): Promise<DocumentSummary[]> {
  if (visibilities.length === 0) return [];
  const rows = await db
    .select(documentColumns)
    .from(documents)
    .where(
      and(
        eq(documents.buildingId, buildingId),
        inArray(documents.visibility, visibilities),
      ),
    )
    .orderBy(documents.title);
  const versions = await versionsOf(
    db,
    rows.map((r) => r.id),
  );
  return rows.flatMap((r) => {
    const list = versions.get(r.id);
    return list?.[0]
      ? [{ ...r, current: list[0], versionCount: list.length }]
      : [];
  });
}

/** One document with its history, if the reader may see it. */
export async function getDocument(
  db: DbOrTx,
  buildingId: string,
  id: string,
  visibilities: DocumentVisibility[],
): Promise<DocumentDetails | null> {
  if (visibilities.length === 0) return null;
  const [row] = await db
    .select(documentColumns)
    .from(documents)
    .where(
      and(
        eq(documents.id, id),
        eq(documents.buildingId, buildingId),
        inArray(documents.visibility, visibilities),
      ),
    );
  if (!row) return null;
  const versions = (await versionsOf(db, [id])).get(id) ?? [];
  return versions[0] ? { ...row, current: versions[0], versions } : null;
}

/**
 * Whether a document of the building may get this category: one of the
 * building's (rules), or the one it already has (`documentId`).
 */
export async function isAllowedCategory(
  db: DbOrTx,
  buildingId: string,
  category: string,
  documentId?: string,
): Promise<boolean> {
  const rules = await getBuildingRules(db, buildingId);
  if (rules.documentCategories.includes(category)) return true;
  if (!documentId) return false;
  const [row] = await db
    .select({ category: documents.category })
    .from(documents)
    .where(
      and(eq(documents.id, documentId), eq(documents.buildingId, buildingId)),
    );
  return row?.category === category;
}

/** All documents of the building, statutes first, for the rules page. */
export async function listDocumentTitles(
  db: DbOrTx,
  buildingId: string,
): Promise<{ id: string; title: string }[]> {
  return db
    .select({ id: documents.id, title: documents.title })
    .from(documents)
    .where(eq(documents.buildingId, buildingId))
    .orderBy(sql`${documents.category} <> 'statutes'`, documents.title);
}

/** The building a document belongs to (for permission checks). */
export async function getDocumentBuildingId(
  db: DbOrTx,
  id: string,
): Promise<string | null> {
  const [row] = await db
    .select({ buildingId: documents.buildingId })
    .from(documents)
    .where(eq(documents.id, id));
  return row?.buildingId ?? null;
}

/** The stored file of a version of a document (newest if `versionId` is null). */
export async function getVersionFile(
  db: DbOrTx,
  documentId: string,
  versionId: string | null,
): Promise<{
  storageKey: string;
  originalName: string;
  mime: string;
  sizeBytes: number;
} | null> {
  const [row] = await db
    .select({
      storageKey: files.storageKey,
      originalName: files.originalName,
      mime: files.mime,
      sizeBytes: files.sizeBytes,
    })
    .from(documentVersions)
    .innerJoin(files, eq(files.id, documentVersions.fileId))
    .where(
      and(
        eq(documentVersions.documentId, documentId),
        versionId ? eq(documentVersions.id, versionId) : undefined,
      ),
    )
    .orderBy(desc(documentVersions.createdAt), desc(documentVersions.id))
    .limit(1);
  return row ?? null;
}

async function insertVersion(
  db: DbOrTx,
  buildingId: string,
  documentId: string,
  version: VersionValues,
  file: UploadedFile,
  userId: string,
): Promise<string> {
  const [stored] = await db
    .insert(files)
    .values({ ...file, buildingId, uploadedBy: userId })
    .returning({ id: files.id });
  const [row] = await db
    .insert(documentVersions)
    .values({
      ...version,
      documentId,
      fileId: stored!.id,
      uploadedBy: userId,
    })
    .returning({ id: documentVersions.id });
  return row!.id;
}

/** A new document with its first version; returns its id. */
export async function createDocument(
  db: DbOrTx,
  buildingId: string,
  values: DocumentValues,
  version: VersionValues,
  file: UploadedFile,
  userId: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(documents)
      .values({ ...values, buildingId, createdBy: userId, updatedBy: userId })
      .returning({ id: documents.id });
    await insertVersion(tx, buildingId, row!.id, version, file, userId);
    return row!.id;
  });
}

/** A new edition of a document of the building; false if there is none. */
export async function addDocumentVersion(
  db: DbOrTx,
  buildingId: string,
  documentId: string,
  version: VersionValues,
  file: UploadedFile,
  userId: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(documents)
      .set({ updatedBy: userId })
      .where(
        and(eq(documents.id, documentId), eq(documents.buildingId, buildingId)),
      )
      .returning({ id: documents.id });
    if (!row) return false;
    await insertVersion(tx, buildingId, documentId, version, file, userId);
    return true;
  });
}

/** Edits title, category and visibility; false if there is no such document. */
export async function updateDocument(
  db: DbOrTx,
  buildingId: string,
  id: string,
  values: DocumentValues,
  userId: string,
): Promise<boolean> {
  const rows = await db
    .update(documents)
    .set({ ...values, updatedBy: userId })
    .where(and(eq(documents.id, id), eq(documents.buildingId, buildingId)))
    .returning({ id: documents.id });
  return rows.length > 0;
}

/**
 * Deletes a document with all versions and their file rows; the rules no
 * longer point to it as their source. Returns the storage keys to remove
 * from disk afterwards, or null if there is none.
 */
export async function deleteDocument(
  db: DbOrTx,
  buildingId: string,
  id: string,
): Promise<string[] | null> {
  return db.transaction(async (tx) => {
    const stored = await tx
      .select({ id: files.id, storageKey: files.storageKey })
      .from(documentVersions)
      .innerJoin(files, eq(files.id, documentVersions.fileId))
      .innerJoin(documents, eq(documents.id, documentVersions.documentId))
      .where(and(eq(documents.id, id), eq(documents.buildingId, buildingId)));
    const deleted = await tx
      .delete(documents)
      .where(and(eq(documents.id, id), eq(documents.buildingId, buildingId)))
      .returning({ id: documents.id });
    if (deleted.length === 0) return null;
    await tx
      .update(buildingRules)
      .set({
        rules: sql`${buildingRules.rules} || '{"rulesSourceDocumentId": null}'::jsonb`,
      })
      .where(
        and(
          eq(buildingRules.buildingId, buildingId),
          sql`${buildingRules.rules}->>'rulesSourceDocumentId' = ${id}`,
        ),
      );
    if (stored.length > 0) {
      await tx.delete(files).where(
        inArray(
          files.id,
          stored.map((f) => f.id),
        ),
      );
    }
    return stored.map((f) => f.storageKey);
  });
}

export type DocumentReader = {
  visibilities: DocumentVisibility[];
  canManage: boolean;
};

/**
 * For pages and the download: how the signed-in user reads the building's
 * documents, or null if they may not (show a 404).
 */
export async function getDocumentReader(
  db: DbOrTx,
  buildingId: string,
): Promise<DocumentReader | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const access = await getBuildingAccess(db, user, buildingId);
  const visibilities = readableVisibilities(access);
  if (!visibilities) return null;
  return { visibilities, canManage: can(access, "documents.manage") };
}
