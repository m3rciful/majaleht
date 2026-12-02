// Fault reports: the forms, who sees and comments on what, which photos are
// accepted (docs/data-model.md, "Заявки"). Pure: used by the server and
// the forms.
import { z } from "zod";
import { FAULT_STATUSES, type FaultStatus } from "@/db/schema/enums";
import { can, type BuildingAccess } from "./permissions";

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 2000;
export const LOCATION_MAX = 200;
export const COMMENT_MAX = 2000;
export const MAX_PHOTOS = 5;
/**
 * All photos of one report together. The form makes them smaller before
 * sending; next.config.ts allows a bit more per request.
 */
export const MAX_PHOTOS_BYTES = 15 * 1024 * 1024;

/** Still to be done, and done (resolved or rejected). */
export const OPEN_STATUSES: readonly FaultStatus[] = ["new", "in_progress"];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((s) => (s === "" ? null : s));

/**
 * A new report. `apartmentId` "" = common areas. Whether the user may report
 * for that place and whether the category is the building's is checked by
 * the action.
 */
export const faultSchema = z.object({
  title: z.string().trim().min(1, "required").max(TITLE_MAX, "tooLong"),
  description: z
    .string()
    .trim()
    .min(1, "required")
    .max(DESCRIPTION_MAX, "tooLong"),
  category: z.string("invalid").trim().min(1, "required").max(40, "invalid"),
  apartmentId: z
    .union([z.literal(""), z.uuid("invalid")], "invalid")
    .transform((s) => (s === "" ? null : s)),
  locationNote: optionalText(LOCATION_MAX),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1, "required").max(COMMENT_MAX, "tooLong"),
});

/** The board sets a status, with an optional note for the reporter. */
export const statusChangeSchema = z.object({
  status: z.enum(FAULT_STATUSES, "invalid"),
  note: optionalText(COMMENT_MAX),
});

export type FaultInput = z.input<typeof faultSchema>;
export type FaultValues = z.output<typeof faultSchema>;

/** What decides who sees a report. */
export type FaultRef = {
  apartmentId: string | null;
  reporterId: string | null;
};

const isMemberOf = (access: BuildingAccess, apartmentId: string | null) =>
  apartmentId !== null &&
  access.memberships.some((m) => m.apartmentId === apartmentId);

/**
 * Who takes part in a report: the board, the reporter and, for a report
 * about an apartment, its people. They comment and see each other's names.
 */
export function isFaultParticipant(
  access: BuildingAccess,
  userId: string,
  report: FaultRef,
): boolean {
  return (
    can(access, "faults.manage") ||
    report.reporterId === userId ||
    isMemberOf(access, report.apartmentId)
  );
}

/**
 * Who sees a report: its participants, and for common areas everybody in
 * the building.
 */
export function canSeeFault(
  access: BuildingAccess,
  userId: string,
  report: FaultRef,
): boolean {
  return (
    isFaultParticipant(access, userId, report) ||
    (report.apartmentId === null && can(access, "faults.read"))
  );
}

/** Apartments (of `apartments`) the user may report a fault for. */
export function reportableApartments<T extends { id: string }>(
  access: BuildingAccess,
  apartments: T[],
): T[] {
  return apartments.filter((a) =>
    can(access, "faults.createForApartment", a.id),
  );
}

/** Photo types accepted, recognized by their first bytes. */
export type PhotoType = "jpeg" | "png" | "webp";

export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

const startsWith = (bytes: Uint8Array, magic: number[], offset = 0) =>
  magic.every((b, i) => bytes[offset + i] === b);

/** The type of an uploaded photo, or null if it is not one we accept. */
export function detectPhotoType(bytes: Uint8Array): PhotoType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "png";
  // "RIFF" ···· "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return "webp";
  return null;
}
