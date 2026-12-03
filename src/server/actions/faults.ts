"use server";

import { after } from "next/server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { routing, type AppLocale } from "@/i18n/routing";
import {
  commentSchema,
  faultSchema,
  isFaultParticipant,
  MAX_PHOTOS,
  MAX_PHOTOS_BYTES,
  statusChangeSchema,
} from "@/lib/faults";
import { requirePermission } from "../access";
import {
  addFaultComment,
  createFault,
  deleteFault,
  getFaultRef,
  getFaultViewer,
  isFaultCategory,
  setFaultStatus,
  type StoredPhoto,
} from "../faults";
import { processPhoto, type ProcessedPhoto } from "../photos";
import { deleteStoredFiles, storeFile } from "../storage";
import { notifyFaultStatus, notifyNewFault } from "../notifications/send";

type FieldError = { field: string; message: string };

export type SaveFaultResult =
  { status: "saved"; id: string } | { status: "invalid"; fields: FieldError[] };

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

/**
 * The uploaded `photos`, re-encoded without metadata (src/server/photos.ts);
 * an error code for the "photos" field otherwise.
 */
async function readPhotos(
  form: FormData,
): Promise<
  { ok: true; photos: ProcessedPhoto[] } | { ok: false; error: FieldError }
> {
  const fail = (message: string) =>
    ({ ok: false, error: { field: "photos", message } }) as const;
  const uploads = form
    .getAll("photos")
    .filter((f): f is File => f instanceof File && f.size > 0);
  if (uploads.length > MAX_PHOTOS) return fail("tooMany");
  if (uploads.reduce((sum, f) => sum + f.size, 0) > MAX_PHOTOS_BYTES)
    return fail("tooLarge");
  const photos: ProcessedPhoto[] = [];
  for (const upload of uploads) {
    const photo = await processPhoto(
      new Uint8Array(await upload.arrayBuffer()),
    );
    if (!photo) return fail("badType");
    photos.push(photo);
  }
  return { ok: true, photos };
}

/**
 * A new report with photos (form data: title, description, category,
 * apartmentId, locationNote, photos). Common areas need `faults.create`,
 * an apartment `faults.createForApartment` there.
 */
export async function createFaultAction(
  buildingId: unknown,
  form: FormData,
): Promise<SaveFaultResult> {
  const building = z.uuid().parse(buildingId);
  await requirePermission(building, "faults.read");

  const parsed = faultSchema.safeParse(
    textFields(form, [
      "title",
      "description",
      "category",
      "apartmentId",
      "locationNote",
    ]),
  );
  if (!parsed.success)
    return { status: "invalid", fields: issues(parsed.error) };
  const values = parsed.data;
  const user = values.apartmentId
    ? await requirePermission(
        building,
        "faults.createForApartment",
        values.apartmentId,
      )
    : await requirePermission(building, "faults.create");

  const db = getDb();
  const fields: FieldError[] = [];
  if (!(await isFaultCategory(db, building, values.category)))
    fields.push({ field: "category", message: "invalid" });
  const upload = await readPhotos(form);
  if (!upload.ok) fields.push(upload.error);
  if (!upload.ok || fields.length > 0) return { status: "invalid", fields };

  // Files first; if the database insert fails they are removed again
  const stored: StoredPhoto[] = [];
  try {
    for (const photo of upload.photos) {
      stored.push({
        ...(await storeFile(photo.bytes)),
        sizeBytes: photo.bytes.byteLength,
        width: photo.width,
        height: photo.height,
      });
    }
    const id = await createFault(db, building, values, stored, user.id);
    after(() => notifyNewFault(id));
    return { status: "saved", id };
  } catch (error) {
    await deleteStoredFiles(stored.map((s) => s.storageKey));
    throw error;
  }
}

/** The report's building, or throws for an unknown report. */
async function reportOf(reportId: unknown) {
  const id = z.uuid().parse(reportId);
  const ref = await getFaultRef(getDb(), id);
  if (!ref) throw new Error("Unknown fault report");
  return { id, ...ref };
}

/** A comment by a participant: the board, the reporter, the apartment's people. */
export async function addFaultCommentAction(
  reportId: unknown,
  input: unknown,
): Promise<SaveFaultResult> {
  const report = await reportOf(reportId);
  const db = getDb();
  const viewer = await getFaultViewer(db, report.buildingId);
  if (!viewer || !isFaultParticipant(viewer.access, viewer.userId, report))
    throw new Error("Not allowed: comment on this fault report");

  const parsed = commentSchema.safeParse(input);
  if (!parsed.success)
    return { status: "invalid", fields: issues(parsed.error) };
  await addFaultComment(
    db,
    report.buildingId,
    report.id,
    parsed.data.body,
    viewer.userId,
  );
  refresh();
  return { status: "saved", id: report.id };
}

/** A new status with an optional note; the board only (`faults.manage`). */
export async function setFaultStatusAction(
  reportId: unknown,
  input: unknown,
): Promise<SaveFaultResult> {
  const report = await reportOf(reportId);
  const user = await requirePermission(report.buildingId, "faults.manage");
  const parsed = statusChangeSchema.safeParse(input);
  if (!parsed.success)
    return { status: "invalid", fields: issues(parsed.error) };
  const result = await setFaultStatus(
    getDb(),
    report.buildingId,
    report.id,
    parsed.data.status,
    parsed.data.note,
    user.id,
  );
  if (result === "changed" || result === "noted") {
    after(() =>
      notifyFaultStatus(report.id, user.id, {
        status: parsed.data.status,
        changed: result === "changed",
        note: parsed.data.note,
      }),
    );
  }
  refresh();
  return { status: "saved", id: report.id };
}

/** Deletes a report with its photos and goes back to the list; the board only. */
export async function deleteFaultAction(
  reportId: unknown,
  locale: AppLocale,
): Promise<void> {
  const report = await reportOf(reportId);
  const lang = z.enum(routing.locales).parse(locale);
  await requirePermission(report.buildingId, "faults.manage");
  const keys = await deleteFault(getDb(), report.buildingId, report.id);
  if (keys) await deleteStoredFiles(keys);
  redirect(`/${lang}/faults`);
}
