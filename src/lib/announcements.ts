// Announcements: the form schema and the building's local date
// (docs/data-model.md, "Объявления").
import { z } from "zod";
import { isRealDate } from "./dates";

export const TITLE_MAX = 120;
export const BODY_MAX = 10_000;

/**
 * The announcement form (strings as typed). `today` is the building's local
 * date: "visible until" may not lie in the past.
 */
export const announcementSchema = (today: string) =>
  z.object({
    title: z.string().trim().min(1, "required").max(TITLE_MAX, "tooLong"),
    body: z.string().trim().min(1, "required").max(BODY_MAX, "tooLong"),
    /** "" = the whole building. */
    staircaseId: z
      .union([z.literal(""), z.uuid()])
      .transform((s) => (s === "" ? null : s)),
    isPinned: z.boolean(),
    /** "" = no end date. */
    visibleUntil: z
      .string()
      .trim()
      .refine((s) => s === "" || isRealDate(s), {
        message: "invalid",
        abort: true,
      })
      .refine((s) => s === "" || s >= today, "past")
      .transform((s) => (s === "" ? null : s)),
  });

export type AnnouncementInput = z.input<ReturnType<typeof announcementSchema>>;
export type AnnouncementValues = z.output<
  ReturnType<typeof announcementSchema>
>;

/** Residents see an announcement up to and including `visibleUntil`. */
export const isExpired = (visibleUntil: string | null, today: string) =>
  visibleUntil !== null && visibleUntil < today;
