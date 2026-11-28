"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { requirePermission } from "../access";
import {
  applyApartmentImport,
  previewApartmentImport,
  readImportFile,
  type ImportPreview,
} from "../apartment-import";
import { ImportFileError } from "../table-file";

export type ImportResult =
  | { status: "fileError"; code: ImportFileError["code"] }
  | { status: "preview"; preview: ImportPreview }
  | { status: "applied"; count: number };

/** Reads the uploaded file (`file` in the form data) and compares it. */
async function preview(
  buildingId: unknown,
  form: FormData,
): Promise<{ id: string; result: ImportResult }> {
  const id = z.uuid().parse(buildingId);
  await requirePermission(id, "building.manage");
  const file = form.get("file");
  if (!(file instanceof File)) {
    return { id, result: { status: "fileError", code: "unreadable" } };
  }
  try {
    const parsed = await readImportFile(file);
    const result = await previewApartmentImport(getDb(), id, parsed);
    return { id, result: { status: "preview", preview: result } };
  } catch (error) {
    if (error instanceof ImportFileError) {
      return { id, result: { status: "fileError", code: error.code } };
    }
    throw error;
  }
}

/** What the file would change; nothing is saved (the board only). */
export async function previewImportAction(
  buildingId: unknown,
  form: FormData,
): Promise<ImportResult> {
  return (await preview(buildingId, form)).result;
}

/**
 * Applies the file. It is read and compared again, so what is saved is what
 * the file says now; with any error nothing is saved and the preview returns.
 */
export async function applyImportAction(
  buildingId: unknown,
  form: FormData,
): Promise<ImportResult> {
  const { id, result } = await preview(buildingId, form);
  if (result.status !== "preview" || result.preview.errors.length > 0) {
    return result;
  }
  await applyApartmentImport(getDb(), id, result.preview.changes);
  refresh();
  return { status: "applied", count: result.preview.changes.length };
}
