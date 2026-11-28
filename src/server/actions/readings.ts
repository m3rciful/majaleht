"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { buildingToday } from "@/lib/dates";
import { can } from "@/lib/permissions";
import {
  checkReadings,
  isPeriod,
  periodOf,
  readingsInputSchema,
  residentWindow,
  submissionMeta,
  type ReadingIssue,
} from "@/lib/readings";
import { getBuildingAccess } from "../access";
import { getBuildingRules } from "../building-rules";
import {
  getApartmentReadings,
  listApartmentsByIds,
  saveReadings,
} from "../readings";
import { getCurrentUser } from "../session";

export type SaveReadingsResult =
  | { status: "saved" }
  /** Errors per meter; nothing saved. */
  | { status: "invalid"; issues: ReadingIssue[] }
  /** Warnings: save again with `confirm` to keep the values. */
  | { status: "confirm"; warnings: ReadingIssue[] }
  /** No value at all. */
  | { status: "empty" }
  /** The board: the form's date is not a date or in the future. */
  | { status: "badDate" }
  /** Residents: the month is closed (after the deadline). */
  | { status: "closed" };

/**
 * Saves an apartment's readings for `period`. Residents and owners
 * (`readings.submit`) only for the current month until the deadline, as
 * "app" with today's date. The board (`readings.manage`) for any month up
 * to the current one, e.g. a paper form with its date.
 */
export async function saveReadingsAction(
  apartmentId: unknown,
  period: unknown,
  input: unknown,
): Promise<SaveReadingsResult> {
  const id = z.uuid().parse(apartmentId);
  const month = z.string().refine(isPeriod).parse(period);
  const data = readingsInputSchema.parse(input);
  const db = getDb();

  const [apartment] = await listApartmentsByIds(db, [id]);
  const user = await getCurrentUser();
  if (!apartment || !user) throw new Error("Not allowed");
  const access = await getBuildingAccess(db, user, apartment.buildingId);
  const asBoard = can(access, "readings.manage");
  if (!asBoard && !can(access, "readings.submit", id))
    throw new Error("Not allowed");

  const today = buildingToday();
  if (asBoard) {
    if (month > periodOf(today)) return { status: "closed" };
  } else {
    const rules = await getBuildingRules(db, apartment.buildingId);
    const window = residentWindow(today, rules.readingsDeadlineDay);
    if (!window.open || window.period !== month) return { status: "closed" };
  }

  const meta = submissionMeta(data, { asBoard, today });
  if (!meta.ok) return { status: "badDate" };

  const { meters } = await getApartmentReadings(db, id, month);
  const checked = checkReadings(
    data.values,
    meters.map((m) => ({ ...m, previous: m.previous?.value ?? null })),
    { asBoard },
  );
  if (checked.errors.length > 0)
    return { status: "invalid", issues: checked.errors };
  if (checked.values.size === 0) return { status: "empty" };
  if (checked.warnings.length > 0 && !data.confirm)
    return { status: "confirm", warnings: checked.warnings };

  await saveReadings(db, {
    apartmentId: id,
    period: month,
    channel: meta.channel,
    readingDate: meta.readingDate,
    values: checked.values,
    userId: user.id,
  });
  refresh();
  return { status: "saved" };
}
