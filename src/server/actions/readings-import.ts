"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { buildingToday } from "@/lib/dates";
import { requirePermission } from "../access";
import { getBuildingRules } from "../building-rules";
import {
  applyReadingsImport,
  previewReadingsImport,
  readReadingsFile,
  type ReadingsImportPreview,
} from "../readings-file";
import { ImportFileError } from "../table-file";

export type ReadingsImportResult =
  | { status: "fileError"; code: ImportFileError["code"] }
  | { status: "preview"; preview: ReadingsImportPreview }
  | { status: "applied"; count: number };

/** Reads the uploaded file (`file` in the form data) and compares it. */
async function preview(buildingId: unknown, form: FormData) {
  const id = z.uuid().parse(buildingId);
  const user = await requirePermission(id, "readings.manage");
  const file = form.get("file");
  if (!(file instanceof File)) {
    return {
      id,
      user,
      result: { status: "fileError", code: "unreadable" } as const,
    };
  }
  try {
    const db = getDb();
    const [parsed, rules] = await Promise.all([
      readReadingsFile(file, buildingToday()),
      getBuildingRules(db, id),
    ]);
    const result = await previewReadingsImport(
      db,
      id,
      parsed,
      rules.readingsDeadlineDay,
    );
    return {
      id,
      user,
      result: { status: "preview", preview: result } as const,
    };
  } catch (error) {
    if (error instanceof ImportFileError) {
      return {
        id,
        user,
        result: { status: "fileError", code: error.code } as const,
      };
    }
    throw error;
  }
}

/** What the file would change; nothing is saved (the board only). */
export async function previewReadingsImportAction(
  buildingId: unknown,
  form: FormData,
): Promise<ReadingsImportResult> {
  return (await preview(buildingId, form)).result;
}

/**
 * Applies the file. It is read and compared again, so what is saved is what
 * the file says now; with any error nothing is saved and the preview returns.
 */
export async function applyReadingsImportAction(
  buildingId: unknown,
  form: FormData,
): Promise<ReadingsImportResult> {
  const { id, user, result } = await preview(buildingId, form);
  if (result.status !== "preview" || result.preview.errors.length > 0) {
    return result;
  }
  await applyReadingsImport(getDb(), id, result.preview.changes, user.id);
  refresh();
  return { status: "applied", count: result.preview.changes.length };
}
