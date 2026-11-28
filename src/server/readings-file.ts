// Import and export of readings files (src/lib/readings-file.ts). No
// permission checks here: the import actions check `readings.manage`, the
// export route `readings.export`.
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartments,
  METER_TYPES,
  meterReadings,
  meters,
  readingSubmissions,
  staircases,
  type MeterType,
  type ReadingChannel,
} from "@/db/schema";
import { deadlineOf, type Period } from "@/lib/readings";
import {
  parseReadingsTable,
  type ExportRow,
  type ParsedReadingsFile,
  type ReadingsFileError,
} from "@/lib/readings-file";
import { saveReadings } from "./readings";
import { readTableFile } from "./table-file";

/** Reads an uploaded .xlsx or CSV readings file. */
export const readReadingsFile = (
  file: File,
  today: string,
): Promise<ParsedReadingsFile> =>
  readTableFile(
    file,
    (rows) => parseReadingsTable(rows, today),
    (p) => p.errors[0]?.code !== "noHeader",
  );

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Apartments, active meters and all readings of a building. */
async function loadBuilding(db: DbOrTx, buildingId: string) {
  const [flats, meterRows, readings] = await Promise.all([
    db
      .select({
        id: apartments.id,
        number: apartments.number,
        status: apartments.status,
        staircase: staircases.number,
      })
      .from(apartments)
      .innerJoin(staircases, eq(staircases.id, apartments.staircaseId))
      .where(eq(apartments.buildingId, buildingId)),
    db
      .select({
        id: meters.id,
        apartmentId: meters.apartmentId,
        type: meters.type,
      })
      .from(meters)
      .innerJoin(apartments, eq(apartments.id, meters.apartmentId))
      .where(
        and(eq(apartments.buildingId, buildingId), eq(meters.isActive, true)),
      )
      .orderBy(asc(meters.location)),
    db
      .select({
        apartmentId: readingSubmissions.apartmentId,
        period: readingSubmissions.period,
        readingDate: readingSubmissions.readingDate,
        channel: readingSubmissions.channel,
        meterId: meterReadings.meterId,
        value: meterReadings.value,
      })
      .from(readingSubmissions)
      .innerJoin(apartments, eq(apartments.id, readingSubmissions.apartmentId))
      .leftJoin(
        meterReadings,
        eq(meterReadings.submissionId, readingSubmissions.id),
      )
      .where(eq(apartments.buildingId, buildingId)),
  ]);
  return { flats, meterRows, readings };
}

export type ReadingsImportChange = {
  apartmentId: string;
  number: string;
  period: Period;
  isNew: boolean;
  readingDate: string;
  /** Changed values only. */
  changed: {
    meterId: string;
    type: MeterType;
    before: number | null;
    after: number;
  }[];
  /** All values of the submission after the import: [meter id, value]. */
  merged: [string, number][];
};

type ReadingsImportWarning = {
  line: number;
  field: MeterType;
  code: "lessThanPrevious";
  previous: number;
};

export type ReadingsImportPreview = {
  changes: ReadingsImportChange[];
  /** Rows that match the database already. */
  unchanged: number;
  errors: ReadingsFileError[];
  /** Saved anyway (old forms, replaced meters), but worth a look. */
  warnings: ReadingsImportWarning[];
};

/**
 * What the file would change. An empty cell keeps the stored value; a new
 * month without a date gets the building's deadline day of that month.
 */
export async function previewReadingsImport(
  db: DbOrTx,
  buildingId: string,
  parsed: ParsedReadingsFile,
  deadlineDay: number,
): Promise<ReadingsImportPreview> {
  const { flats, meterRows, readings } = await loadBuilding(db, buildingId);
  const byNumber = new Map(flats.map((f) => [f.number.toLowerCase(), f]));
  const stored = (apartmentId: string, period: Period) =>
    readings.filter(
      (r) => r.apartmentId === apartmentId && r.period === period,
    );

  // Each meter's values by month, with the file's values on top
  const timeline = new Map<string, Map<Period, number>>();
  for (const r of readings) {
    if (r.meterId === null || r.value === null) continue;
    const t = timeline.get(r.meterId) ?? new Map<Period, number>();
    t.set(r.period, r.value);
    timeline.set(r.meterId, t);
  }

  const errors = [...parsed.errors];
  const warnings: ReadingsImportWarning[] = [];
  const changes: ReadingsImportChange[] = [];
  const pending: { line: number; change: ReadingsImportChange }[] = [];
  let unchanged = 0;

  for (const row of parsed.rows) {
    const flat = byNumber.get(row.number.toLowerCase());
    if (!flat) {
      errors.push({ line: row.line, code: "unknownApartment" });
      continue;
    }
    const current = stored(flat.id, row.period);
    const values = new Map<string, number>(
      current
        .filter((c) => c.meterId !== null && c.value !== null)
        .map((c) => [c.meterId!, c.value!]),
    );
    const changed: ReadingsImportChange["changed"] = [];
    let ok = true;
    for (const [type, value] of Object.entries(row.values) as [
      MeterType,
      number,
    ][]) {
      const candidates = meterRows.filter(
        (m) => m.apartmentId === flat.id && m.type === type,
      );
      if (candidates.length !== 1) {
        errors.push({
          line: row.line,
          field: type,
          code: candidates.length === 0 ? "noMeter" : "severalMeters",
        });
        ok = false;
        continue;
      }
      const meterId = candidates[0]!.id;
      const before = values.get(meterId) ?? null;
      if (before !== value)
        changed.push({ meterId, type, before, after: value });
      values.set(meterId, value);
    }
    if (!ok) continue;

    const existingDate = current[0]?.readingDate ?? null;
    const readingDate =
      row.readingDate ?? existingDate ?? deadlineOf(row.period, deadlineDay);
    if (changed.length === 0 && readingDate === existingDate) {
      unchanged++;
      continue;
    }
    for (const [meterId, value] of values) {
      const t = timeline.get(meterId) ?? new Map<Period, number>();
      t.set(row.period, value);
      timeline.set(meterId, t);
    }
    const change: ReadingsImportChange = {
      apartmentId: flat.id,
      number: flat.number,
      period: row.period,
      isNew: current.length === 0,
      readingDate,
      changed,
      merged: [...values],
    };
    changes.push(change);
    pending.push({ line: row.line, change });
  }

  // A value below the month before (after the whole file is merged)
  for (const { line, change } of pending) {
    for (const c of change.changed) {
      const t = timeline.get(c.meterId);
      if (!t) continue;
      const earlier = [...t.keys()]
        .filter((p) => p < change.period)
        .sort()
        .at(-1);
      const previous = earlier === undefined ? undefined : t.get(earlier);
      if (previous !== undefined && c.after < previous) {
        warnings.push({
          line,
          field: c.type,
          code: "lessThanPrevious",
          previous,
        });
      }
    }
  }

  errors.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  changes.sort(
    (a, b) =>
      a.number.localeCompare(b.number, undefined, { numeric: true }) ||
      a.period.localeCompare(b.period),
  );
  return { changes, unchanged, errors, warnings };
}

/** Applies the changes of a preview in one transaction, as "import". */
export async function applyReadingsImport(
  db: DbOrTx,
  buildingId: string,
  changes: ReadingsImportChange[],
  userId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const ids = [...new Set(changes.map((c) => c.apartmentId))];
    if (ids.length === 0) return;
    const found = await tx
      .select({ id: apartments.id })
      .from(apartments)
      .where(
        and(eq(apartments.buildingId, buildingId), inArray(apartments.id, ids)),
      );
    if (found.length !== ids.length) {
      throw new Error("Apartment of another building");
    }
    for (const change of changes) {
      await saveReadings(tx, {
        apartmentId: change.apartmentId,
        period: change.period,
        channel: "import",
        readingDate: change.readingDate,
        values: new Map(change.merged),
        userId,
      });
    }
  });
}

/**
 * One row per apartment for a month: this month's values, the last ones
 * before it and the usage, added up per meter type.
 */
export async function getReadingsExport(
  db: DbOrTx,
  buildingId: string,
  period: Period,
): Promise<{ types: MeterType[]; rows: ExportRow[] }> {
  const { flats, meterRows, readings } = await loadBuilding(db, buildingId);
  const types = METER_TYPES.filter((t) => meterRows.some((m) => m.type === t));
  const sum = (ns: number[]) =>
    ns.length === 0 ? null : round(ns.reduce((a, b) => a + b, 0));

  const rows = flats
    .sort((a, b) =>
      a.number.localeCompare(b.number, undefined, { numeric: true }),
    )
    .map((flat): ExportRow => {
      const mine = readings.filter((r) => r.apartmentId === flat.id);
      const submission = mine.find((r) => r.period === period);
      const meterValues: ExportRow["meters"] = {};
      for (const type of types) {
        const ofType = meterRows.filter(
          (m) => m.apartmentId === flat.id && m.type === type,
        );
        if (ofType.length === 0) continue;
        const current: number[] = [];
        const previous: number[] = [];
        for (const m of ofType) {
          const values = mine.filter((r) => r.meterId === m.id);
          const now = values.find((r) => r.period === period)?.value;
          if (now !== undefined && now !== null) current.push(now);
          const before = values
            .filter((r) => r.period < period)
            .sort((a, b) => b.period.localeCompare(a.period))[0]?.value;
          if (before !== undefined && before !== null) previous.push(before);
        }
        const c = sum(current);
        const p = sum(previous);
        meterValues[type] = {
          current: c,
          previous: p,
          usage: c !== null && p !== null ? round(c - p) : null,
        };
      }
      return {
        number: flat.number,
        staircase: flat.staircase,
        vacant: flat.status === "vacant",
        period,
        readingDate: submission?.readingDate ?? null,
        channel: (submission?.channel as ReadingChannel | undefined) ?? null,
        meters: meterValues,
      };
    });
  return { types, rows };
}
