// Meter readings (phase 2, step 2). The data functions do not check
// permissions: pages and actions do (readings.submit for an apartment,
// readings.manage for the board). Rules on values: src/lib/readings.ts.
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartments,
  meterReadings,
  meters,
  readingSubmissions,
  staircases,
  type ApartmentStatus,
  type MeterLocation,
  type MeterType,
  type ReadingChannel,
} from "@/db/schema";
import type { Period } from "@/lib/readings";

const byNumber = (a: { number: string }, b: { number: string }) =>
  a.number.localeCompare(b.number, undefined, { numeric: true });

/** Apartments by id, sorted by number (for choosing one). */
export async function listApartmentsByIds(
  db: DbOrTx,
  ids: string[],
): Promise<{ id: string; number: string; buildingId: string }[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      id: apartments.id,
      number: apartments.number,
      buildingId: apartments.buildingId,
    })
    .from(apartments)
    .where(inArray(apartments.id, ids));
  return rows.sort(byNumber);
}

export type MeterWithReadings = {
  id: string;
  type: MeterType;
  location: MeterLocation | null;
  serialNumber: string | null;
  /** The last reading before the period. */
  previous: { value: number; period: Period } | null;
  /** The reading before `previous` (for last month's usage). */
  beforePrevious: number | null;
  /** This period's value, if submitted. */
  current: number | null;
};

export type Submission = {
  id: string;
  channel: ReadingChannel;
  readingDate: string;
  submittedBy: string | null;
  submittedAt: Date;
};

const meterOrder = sql`array_position(array['cold_water','hot_water','gas','heat','electricity']::meter_type[], ${meters.type})`;

/** Active meters of an apartment with their readings around `period`. */
export async function getApartmentReadings(
  db: DbOrTx,
  apartmentId: string,
  period: Period,
): Promise<{ meters: MeterWithReadings[]; submission: Submission | null }> {
  const [meterRows, [submission]] = await Promise.all([
    db
      .select({
        id: meters.id,
        type: meters.type,
        location: meters.location,
        serialNumber: meters.serialNumber,
      })
      .from(meters)
      .where(
        and(eq(meters.apartmentId, apartmentId), eq(meters.isActive, true)),
      )
      .orderBy(meterOrder, asc(meters.location)),
    db
      .select({
        id: readingSubmissions.id,
        channel: readingSubmissions.channel,
        readingDate: readingSubmissions.readingDate,
        submittedBy: readingSubmissions.submittedBy,
        submittedAt: readingSubmissions.submittedAt,
      })
      .from(readingSubmissions)
      .where(
        and(
          eq(readingSubmissions.apartmentId, apartmentId),
          eq(readingSubmissions.period, period),
        ),
      ),
  ]);
  if (meterRows.length === 0)
    return { meters: [], submission: submission ?? null };

  const meterIds = meterRows.map((m) => m.id);
  // The two latest readings of each meter before the period
  const rank = sql<number>`row_number() over (partition by ${meterReadings.meterId} order by ${readingSubmissions.period} desc)`;
  const ranked = db
    .select({
      meterId: meterReadings.meterId,
      value: meterReadings.value,
      period: readingSubmissions.period,
      rank: rank.as("rank"),
    })
    .from(meterReadings)
    .innerJoin(
      readingSubmissions,
      eq(readingSubmissions.id, meterReadings.submissionId),
    )
    .where(
      and(
        inArray(meterReadings.meterId, meterIds),
        lt(readingSubmissions.period, period),
      ),
    )
    .as("ranked");
  const [history, current] = await Promise.all([
    db
      .select()
      .from(ranked)
      .where(sql`${ranked.rank} <= 2`),
    submission
      ? db
          .select({
            meterId: meterReadings.meterId,
            value: meterReadings.value,
          })
          .from(meterReadings)
          .where(eq(meterReadings.submissionId, submission.id))
      : Promise.resolve([]),
  ]);

  return {
    submission: submission ?? null,
    meters: meterRows.map((m) => {
      const mine = history.filter((h) => h.meterId === m.id);
      const prev = mine.find((h) => Number(h.rank) === 1);
      const before = mine.find((h) => Number(h.rank) === 2);
      return {
        ...m,
        // numeric comes back as a string from a subquery
        previous: prev
          ? { value: Number(prev.value), period: prev.period }
          : null,
        beforePrevious: before ? Number(before.value) : null,
        current: current.find((c) => c.meterId === m.id)?.value ?? null,
      };
    }),
  };
}

/**
 * Saves an apartment's readings for a period: creates or updates its
 * submission, sets the given values and removes the cleared ones. A value
 * changed by someone other than the one who submitted is marked corrected.
 * `values` must hold meters of this apartment only (the caller checks).
 */
export async function saveReadings(
  db: DbOrTx,
  {
    apartmentId,
    period,
    channel,
    readingDate,
    values,
    userId,
  }: {
    apartmentId: string;
    period: Period;
    channel: ReadingChannel;
    readingDate: string;
    values: Map<string, number>;
    userId: string;
  },
): Promise<string> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: readingSubmissions.id,
        submittedBy: readingSubmissions.submittedBy,
      })
      .from(readingSubmissions)
      .where(
        and(
          eq(readingSubmissions.apartmentId, apartmentId),
          eq(readingSubmissions.period, period),
        ),
      )
      .for("update");

    let submissionId: string;
    let isCorrection = false;
    if (existing) {
      submissionId = existing.id;
      isCorrection = existing.submittedBy !== userId;
      // The channel stays as first submitted: a correction of an app
      // submission is still one
      await tx
        .update(readingSubmissions)
        .set({ readingDate, updatedBy: userId })
        .where(eq(readingSubmissions.id, submissionId));
    } else {
      const [row] = await tx
        .insert(readingSubmissions)
        .values({
          apartmentId,
          period,
          channel,
          readingDate,
          submittedBy: userId,
          updatedBy: userId,
        })
        .returning({ id: readingSubmissions.id });
      submissionId = row!.id;
    }

    const stored = await tx
      .select({
        id: meterReadings.id,
        meterId: meterReadings.meterId,
        value: meterReadings.value,
      })
      .from(meterReadings)
      .where(eq(meterReadings.submissionId, submissionId));

    const cleared = stored.filter((s) => !values.has(s.meterId));
    if (cleared.length > 0) {
      await tx.delete(meterReadings).where(
        inArray(
          meterReadings.id,
          cleared.map((c) => c.id),
        ),
      );
    }
    for (const [meterId, value] of values) {
      const old = stored.find((s) => s.meterId === meterId);
      if (!old) {
        await tx.insert(meterReadings).values({ submissionId, meterId, value });
      } else if (old.value !== value) {
        await tx
          .update(meterReadings)
          .set({
            value,
            ...(isCorrection && {
              correctedBy: userId,
              correctedAt: new Date(),
            }),
          })
          .where(eq(meterReadings.id, old.id));
      }
    }
    return submissionId;
  });
}

export type OverviewApartment = {
  id: string;
  number: string;
  status: ApartmentStatus;
  submission: { channel: ReadingChannel; readingDate: string } | null;
};

export type OverviewStaircase = {
  id: string;
  number: number;
  apartments: OverviewApartment[];
  /** Active (not vacant) apartments without a submission. */
  missing: number;
};

/** Who has submitted for a period, by staircase (the board). */
export async function getReadingsOverview(
  db: DbOrTx,
  buildingId: string,
  period: Period,
): Promise<OverviewStaircase[]> {
  const [stairs, rows] = await Promise.all([
    db
      .select({ id: staircases.id, number: staircases.number })
      .from(staircases)
      .where(eq(staircases.buildingId, buildingId))
      .orderBy(asc(staircases.number)),
    db
      .select({
        id: apartments.id,
        staircaseId: apartments.staircaseId,
        number: apartments.number,
        status: apartments.status,
        channel: readingSubmissions.channel,
        readingDate: readingSubmissions.readingDate,
      })
      .from(apartments)
      .leftJoin(
        readingSubmissions,
        and(
          eq(readingSubmissions.apartmentId, apartments.id),
          eq(readingSubmissions.period, period),
        ),
      )
      .where(eq(apartments.buildingId, buildingId)),
  ]);
  return stairs.map((s) => {
    const list = rows
      .filter((r) => r.staircaseId === s.id)
      .sort(byNumber)
      .map((r) => ({
        id: r.id,
        number: r.number,
        status: r.status,
        submission:
          r.channel && r.readingDate
            ? { channel: r.channel, readingDate: r.readingDate }
            : null,
      }));
    return {
      ...s,
      apartments: list,
      missing: list.filter((a) => a.status !== "vacant" && !a.submission)
        .length,
    };
  });
}

export type HistoryMonth = {
  period: Period;
  channel: ReadingChannel;
  readingDate: string;
  /** meter id → value and usage since the meter's reading before. */
  values: Record<string, { value: number; usage: number | null }>;
};

/**
 * All readings of an apartment, newest month first, with the meters that
 * appear in them or are active (a replaced meter keeps its history).
 */
export async function getReadingHistory(
  db: DbOrTx,
  apartmentId: string,
): Promise<{
  meters: Pick<MeterWithReadings, "id" | "type" | "location">[];
  months: HistoryMonth[];
}> {
  const [meterRows, rows] = await Promise.all([
    db
      .select({
        id: meters.id,
        type: meters.type,
        location: meters.location,
        isActive: meters.isActive,
      })
      .from(meters)
      .where(eq(meters.apartmentId, apartmentId))
      .orderBy(meterOrder, asc(meters.location)),
    db
      .select({
        period: readingSubmissions.period,
        channel: readingSubmissions.channel,
        readingDate: readingSubmissions.readingDate,
        meterId: meterReadings.meterId,
        value: meterReadings.value,
      })
      .from(readingSubmissions)
      .leftJoin(
        meterReadings,
        eq(meterReadings.submissionId, readingSubmissions.id),
      )
      .where(eq(readingSubmissions.apartmentId, apartmentId))
      .orderBy(asc(readingSubmissions.period)),
  ]);

  const last = new Map<string, number>();
  const months = new Map<Period, HistoryMonth>();
  for (const r of rows) {
    const month = months.get(r.period) ?? {
      period: r.period,
      channel: r.channel,
      readingDate: r.readingDate,
      values: {},
    };
    months.set(r.period, month);
    if (r.meterId === null || r.value === null) continue;
    const before = last.get(r.meterId);
    month.values[r.meterId] = {
      value: r.value,
      usage:
        before === undefined
          ? null
          : Math.round((r.value - before) * 1000) / 1000,
    };
    last.set(r.meterId, r.value);
  }
  const used = new Set(rows.map((r) => r.meterId));
  return {
    meters: meterRows
      .filter((m) => m.isActive || used.has(m.id))
      .map(({ id, type, location }) => ({ id, type, location })),
    months: [...months.values()].reverse(),
  };
}
