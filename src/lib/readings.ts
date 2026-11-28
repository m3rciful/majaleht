// Meter readings without the database (docs/data-model.md, "Счётчики и
// показания"): the month and its deadline, parsing typed values and checking
// them against the previous readings.
import { z } from "zod";
import type { ReadingChannel } from "@/db/schema/enums";
import { isRealDate } from "./dates";

/** A month, "2026-11". */
export type Period = string;

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isPeriod = (s: string) => PERIOD.test(s);

/** The month of a date ("2026-11-28" → "2026-11"). */
export const periodOf = (date: string): Period => date.slice(0, 7);

function parts(period: Period): [number, number] {
  const m = PERIOD.exec(period);
  if (!m) throw new Error(`Not a period: ${period}`);
  return [Number(m[1]), Number(m[2])];
}

const pad = (n: number) => String(n).padStart(2, "0");

export function shiftPeriod(period: Period, months: number): Period {
  const [y, m] = parts(period);
  const index = y * 12 + (m - 1) + months;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

const daysInMonth = (period: Period) => {
  const [y, m] = parts(period);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/**
 * Last day residents may submit for `period` (inclusive). A deadline day
 * the month does not have (31 in November) means its last day.
 */
export function deadlineOf(period: Period, deadlineDay: number): string {
  return `${period}-${pad(Math.min(deadlineDay, daysInMonth(period)))}`;
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

/**
 * What residents may do today: submit for this month until its deadline,
 * then wait for the next month (opens on its 1st).
 */
export type ResidentWindow =
  | { open: true; period: Period; deadline: string; daysLeft: number }
  | { open: false; period: Period; nextPeriod: Period; opensOn: string };

export function residentWindow(
  today: string,
  deadlineDay: number,
): ResidentWindow {
  const period = periodOf(today);
  const deadline = deadlineOf(period, deadlineDay);
  if (today <= deadline) {
    return {
      open: true,
      period,
      deadline,
      daysLeft: daysBetween(today, deadline),
    };
  }
  const nextPeriod = shiftPeriod(period, 1);
  return { open: false, period, nextPeriod, opensOn: `${nextPeriod}-01` };
}

/** The month from a `?period=` parameter, not after `current`. */
export function chosenPeriod(value: unknown, current: Period): Period {
  return typeof value === "string" && isPeriod(value) && value <= current
    ? value
    : current;
}

/** First day of a period as a Date (for formatting the month name). */
export const periodDate = (period: Period) =>
  new Date(`${period}-15T12:00:00Z`);

/** A calendar date as a Date at noon UTC: the same day in Tallinn. */
export const calendarDate = (date: string) => new Date(`${date}T12:00:00Z`);

// ---------------------------------------------------------------------------
// Values

const VALUE_MAX = 999_999_999;

/**
 * A typed meter value: "" → null; "123,45" → 123.45; at most three
 * decimals (numeric(12,3)); anything else → NaN.
 */
export function parseMeterValue(value: string): number | null {
  const s = value.trim().replace(/\s/g, "").replace(",", ".");
  if (s === "") return null;
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return Number.NaN;
  const n = Number(s);
  return n <= VALUE_MAX ? n : Number.NaN;
}

/** The form: meter id → value as typed; empty meters are not stored. */
export const readingsInputSchema = z.object({
  values: z.record(z.uuid(), z.string().max(30)),
  /** The board: the date on the paper form. */
  readingDate: z.string().optional(),
  /** The board: "paper" for a form typed in. */
  channel: z.enum(["app", "paper"]).optional(),
  /** Save despite warnings (the user confirmed). */
  confirm: z.boolean().default(false),
});

/** A meter with what the checks need. */
export type MeterForCheck = {
  id: string;
  /** The last reading before this month. */
  previous: number | null;
  /** The one before it: previous − beforePrevious = last month's usage. */
  beforePrevious: number | null;
};

export type ReadingIssue =
  | { meterId: string; code: "invalid" }
  | { meterId: string; code: "lessThanPrevious"; previous: number }
  | { meterId: string; code: "highUsage"; usage: number; usual: number };

export type CheckedReadings = {
  /** meter id → value; only meters with a value. */
  values: Map<string, number>;
  /** Not saved. */
  errors: ReadingIssue[];
  /** Saved only after the user confirms. */
  warnings: ReadingIssue[];
};

/** Usage this many times last month's is worth a second look. */
const HIGH_USAGE_FACTOR = 3;

/**
 * Parses and checks typed values. A value below the previous one is an
 * error for residents and a warning for the board (typos on paper forms,
 * a replaced meter). Unknown meter ids are ignored.
 */
export function checkReadings(
  typed: Record<string, string>,
  meters: MeterForCheck[],
  { asBoard }: { asBoard: boolean },
): CheckedReadings {
  const values = new Map<string, number>();
  const errors: ReadingIssue[] = [];
  const warnings: ReadingIssue[] = [];
  for (const meter of meters) {
    const value = parseMeterValue(typed[meter.id] ?? "");
    if (value === null) continue;
    if (Number.isNaN(value)) {
      errors.push({ meterId: meter.id, code: "invalid" });
      continue;
    }
    values.set(meter.id, value);
    if (meter.previous === null) continue;
    if (value < meter.previous) {
      (asBoard ? warnings : errors).push({
        meterId: meter.id,
        code: "lessThanPrevious",
        previous: meter.previous,
      });
      continue;
    }
    if (meter.beforePrevious === null) continue;
    const usual = meter.previous - meter.beforePrevious;
    const usage = value - meter.previous;
    if (usual > 0 && usage > usual * HIGH_USAGE_FACTOR) {
      warnings.push({ meterId: meter.id, code: "highUsage", usage, usual });
    }
  }
  return { values, errors, warnings };
}

/** Channel and date of a submission; residents always "app" and today. */
export function submissionMeta(
  input: { readingDate?: string; channel?: ReadingChannel },
  { asBoard, today }: { asBoard: boolean; today: string },
): { ok: true; channel: ReadingChannel; readingDate: string } | { ok: false } {
  if (!asBoard) return { ok: true, channel: "app", readingDate: today };
  const readingDate = input.readingDate?.trim() || today;
  if (!isRealDate(readingDate) || readingDate > today) return { ok: false };
  return { ok: true, channel: input.channel ?? "paper", readingDate };
}
