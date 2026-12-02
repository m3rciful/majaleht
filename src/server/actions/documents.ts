"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { routing, type AppLocale } from "@/i18n/routing";
import {
  cleanFileName,
  detectDocumentType,
  documentSchema,
  MAX_DOCUMENT_BYTES,
  newDocumentSchema,
  versionSchema,
} from "@/lib/documents";
import { requirePermission } from "../access";
import {
  addDocumentVersion,
  createDocument,
  deleteDocument,
  getDocumentBuildingId,
  isAllowedCategory,
  updateDocument,
  type UploadedFile,
} from "../documents";
import { deleteStoredFiles, storeFile } from "../storage";

type FieldError = { field: string; message: string };

export type SaveDocumentResult =
  { status: "saved"; id: string } | { status: "invalid"; fields: FieldError[] };

const badCategory: FieldError = { field: "category", message: "invalid" };

const issues = (error: z.ZodError): FieldError[] =>
  error.issues.map((i) => ({ field: String(i.path[0]), message: i.message }));

/** Text fields of the form data ("" for missing ones). */
function textFields(form: FormData, names: string[]): Record<string, string> {
  return Object.fromEntries(
    names.map((n) => {
      const value = form.get(n);
      return [n, typeof value === "string" ? value : ""];
    }),
  );
}

/** Checks the uploaded `file`; an error code for the "file" field otherwise. */
async function readUpload(
  form: FormData,
): Promise<
  | { ok: true; bytes: Uint8Array; name: string; mime: string }
  | { ok: false; error: FieldError }
> {
  const file = form.get("file");
  const fail = (message: string) =>
    ({ ok: false, error: { field: "file", message } }) as const;
  if (!(file instanceof File) || file.size === 0) return fail("required");
  if (file.size > MAX_DOCUMENT_BYTES) return fail("tooLarge");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = cleanFileName(file.name);
  const mime = detectDocumentType(bytes, name);
  return mime ? { ok: true, bytes, name, mime } : fail("badType");
}

/**
 * Saves the file to disk, then runs `record` (the database rows). If that
 * fails the file is removed again, so no orphan stays on disk.
 */
async function storeAndRecord<T>(
  upload: { bytes: Uint8Array; name: string; mime: string },
  record: (file: UploadedFile) => Promise<T>,
): Promise<T> {
  const stored = await storeFile(upload.bytes);
  try {
    return await record({
      ...stored,
      originalName: upload.name,
      mime: upload.mime,
      sizeBytes: upload.bytes.byteLength,
    });
  } catch (error) {
    await deleteStoredFiles([stored.storageKey]);
    throw error;
  }
}

/**
 * A new document with its file (form data: title, category, visibility,
 * documentDate, note, file); the board only (`documents.manage`).
 */
export async function createDocumentAction(
  buildingId: unknown,
  form: FormData,
): Promise<SaveDocumentResult> {
  const building = z.uuid().parse(buildingId);
  const user = await requirePermission(building, "documents.manage");

  const parsed = newDocumentSchema.safeParse(
    textFields(form, [
      "title",
      "category",
      "visibility",
      "documentDate",
      "note",
    ]),
  );
  const upload = await readUpload(form);
  const fields = [
    ...(parsed.success ? [] : issues(parsed.error)),
    ...(upload.ok ? [] : [upload.error]),
  ];
  if (
    parsed.success &&
    !(await isAllowedCategory(getDb(), building, parsed.data.category))
  )
    fields.push(badCategory);
  if (!parsed.success || !upload.ok || fields.length > 0)
    return { status: "invalid", fields };

  const { documentDate, note, ...values } = parsed.data;
  const id = await storeAndRecord(upload, (file) =>
    createDocument(
      getDb(),
      building,
      values,
      { documentDate, note },
      file,
      user.id,
    ),
  );
  return { status: "saved", id };
}

/** A new edition of a document (form data: documentDate, note, file). */
export async function addDocumentVersionAction(
  documentId: unknown,
  form: FormData,
): Promise<SaveDocumentResult> {
  const id = z.uuid().parse(documentId);
  const db = getDb();
  const building = await getDocumentBuildingId(db, id);
  if (!building) throw new Error("Unknown document");
  const user = await requirePermission(building, "documents.manage");

  const parsed = versionSchema.safeParse(
    textFields(form, ["documentDate", "note"]),
  );
  const upload = await readUpload(form);
  const fields = [
    ...(parsed.success ? [] : issues(parsed.error)),
    ...(upload.ok ? [] : [upload.error]),
  ];
  if (!parsed.success || !upload.ok) return { status: "invalid", fields };

  const added = await storeAndRecord(upload, (file) =>
    addDocumentVersion(db, building, id, parsed.data, file, user.id),
  );
  if (!added) throw new Error("Unknown document");
  refresh();
  return { status: "saved", id };
}

/**
 * Edits title, category (one of the building's, or the one it has) and
 * visibility; the board only.
 */
export async function updateDocumentAction(
  documentId: unknown,
  input: unknown,
): Promise<SaveDocumentResult> {
  const id = z.uuid().parse(documentId);
  const db = getDb();
  const building = await getDocumentBuildingId(db, id);
  if (!building) throw new Error("Unknown document");
  const user = await requirePermission(building, "documents.manage");

  const parsed = documentSchema.safeParse(input);
  if (!parsed.success)
    return { status: "invalid", fields: issues(parsed.error) };
  if (!(await isAllowedCategory(db, building, parsed.data.category, id)))
    return { status: "invalid", fields: [badCategory] };
  if (!(await updateDocument(db, building, id, parsed.data, user.id)))
    throw new Error("Unknown document");
  return { status: "saved", id };
}

/** Deletes a document with all its files and goes back to the list. */
export async function deleteDocumentAction(
  documentId: unknown,
  locale: AppLocale,
): Promise<void> {
  const id = z.uuid().parse(documentId);
  const lang = z.enum(routing.locales).parse(locale);
  const db = getDb();
  const building = await getDocumentBuildingId(db, id);
  if (!building) throw new Error("Unknown document");
  await requirePermission(building, "documents.manage");
  const keys = await deleteDocument(db, building, id);
  if (keys) await deleteStoredFiles(keys);
  redirect(`/${lang}/documents`);
}
