"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { routing, type AppLocale } from "@/i18n/routing";
import { announcementSchema } from "@/lib/announcements";
import { buildingToday } from "@/lib/dates";
import { requirePermission } from "../access";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncementBuildingId,
  updateAnnouncement,
} from "../announcements";

export type SaveAnnouncementResult =
  | { status: "saved"; id: string }
  | { status: "invalid"; fields: { field: string; message: string }[] };

/**
 * Creates an announcement (`id` null) or edits one; the board only
 * (`announcements.publish`). An edit takes the building from the stored row.
 */
export async function saveAnnouncementAction(
  buildingId: unknown,
  announcementId: unknown,
  input: unknown,
): Promise<SaveAnnouncementResult> {
  const db = getDb();
  const id = z.uuid().nullable().parse(announcementId);
  const building =
    id === null
      ? z.uuid().parse(buildingId)
      : await getAnnouncementBuildingId(db, id);
  if (!building) throw new Error("Unknown announcement");
  const user = await requirePermission(building, "announcements.publish");

  const parsed = announcementSchema(buildingToday()).safeParse(input);
  if (!parsed.success) {
    return {
      status: "invalid",
      fields: parsed.error.issues.map((i) => ({
        field: String(i.path[0]),
        message: i.message,
      })),
    };
  }
  const result =
    id === null
      ? await createAnnouncement(db, building, parsed.data, user.id)
      : await updateAnnouncement(db, building, id, parsed.data, user.id);
  if (!result) throw new Error("Unknown announcement");
  if (result.status === "badStaircase") {
    return {
      status: "invalid",
      fields: [{ field: "staircaseId", message: "invalid" }],
    };
  }
  return result;
}

/** Deletes an announcement and goes back to the list; the board only. */
export async function deleteAnnouncementAction(
  announcementId: unknown,
  locale: AppLocale,
): Promise<void> {
  const id = z.uuid().parse(announcementId);
  const lang = z.enum(routing.locales).parse(locale);
  const db = getDb();
  const buildingId = await getAnnouncementBuildingId(db, id);
  if (!buildingId) throw new Error("Unknown announcement");
  await requirePermission(buildingId, "announcements.publish");
  await deleteAnnouncement(db, buildingId, id);
  redirect(`/${lang}`);
}
