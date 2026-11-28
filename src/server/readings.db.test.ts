import { and, eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import {
  apartments,
  meterReadings,
  meters,
  readingSubmissions,
} from "@/db/schema";
import type { Tx } from "@/db/client";
import { dbTest as test, expectConstraintError } from "@/test/db";
import { createBuilding, createUser } from "@/test/factories";
import {
  getApartmentReadings,
  getReadingsOverview,
  listApartmentsByIds,
  saveReadings,
} from "./readings";

async function metersOf(tx: Tx, apartmentId: string) {
  const rows = await tx
    .select({ id: meters.id, type: meters.type })
    .from(meters)
    .where(eq(meters.apartmentId, apartmentId));
  const byType = Object.fromEntries(rows.map((m) => [m.type, m.id]));
  return byType as Record<"cold_water" | "hot_water" | "gas", string>;
}

describe("readings", () => {
  test("previous readings and this month's, meters in a fixed order", async ({
    tx,
  }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartment = rows[0]!;
    const user = await createUser(tx);
    const m = await metersOf(tx, apartment.id);
    const save = (period: string, cold: number, hot?: number) =>
      saveReadings(tx, {
        apartmentId: apartment.id,
        period,
        channel: "app",
        readingDate: `${period}-20`,
        values: new Map([
          [m.cold_water, cold],
          ...(hot === undefined ? [] : ([[m.hot_water, hot]] as const)),
        ]),
        userId: user.id,
      });
    await save("2026-08", 90, 40);
    await save("2026-09", 95.5);
    await save("2026-10", 100, 45);
    await save("2026-12", 120); // later: ignored for November

    const nov = await getApartmentReadings(tx, apartment.id, "2026-11");
    expect(nov.submission).toBeNull();
    expect(nov.meters.map((x) => x.type)).toEqual([
      "cold_water",
      "hot_water",
      "gas",
    ]);
    const [cold, hot, gas] = nov.meters;
    expect(cold).toMatchObject({
      previous: { value: 100, period: "2026-10" },
      beforePrevious: 95.5,
      current: null,
    });
    // Hot water skipped September: the one before October is August
    expect(hot).toMatchObject({
      previous: { value: 45, period: "2026-10" },
      beforePrevious: 40,
    });
    expect(gas).toMatchObject({ previous: null, beforePrevious: null });

    const oct = await getApartmentReadings(tx, apartment.id, "2026-10");
    expect(oct.submission).toMatchObject({
      channel: "app",
      readingDate: "2026-10-20",
      submittedBy: user.id,
    });
    expect(oct.meters[0]?.current).toBe(100);
  });

  test("saving again updates, clears and marks the board's corrections", async ({
    tx,
  }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartmentId = rows[0]!.id;
    const resident = await createUser(tx);
    const board = await createUser(tx);
    const m = await metersOf(tx, apartmentId);
    const base = { apartmentId, period: "2026-11" };

    const id = await saveReadings(tx, {
      ...base,
      channel: "app",
      readingDate: "2026-11-20",
      values: new Map([
        [m.cold_water, 10],
        [m.hot_water, 5],
      ]),
      userId: resident.id,
    });
    // The resident fixes their own value: not a correction
    await saveReadings(tx, {
      ...base,
      channel: "app",
      readingDate: "2026-11-21",
      values: new Map([
        [m.cold_water, 11],
        [m.hot_water, 5],
      ]),
      userId: resident.id,
    });
    // The board changes hot water and clears cold water
    const again = await saveReadings(tx, {
      ...base,
      channel: "paper",
      readingDate: "2026-11-22",
      values: new Map([[m.hot_water, 6]]),
      userId: board.id,
    });
    expect(again).toBe(id);

    const [submission] = await tx
      .select()
      .from(readingSubmissions)
      .where(eq(readingSubmissions.id, id));
    expect(submission).toMatchObject({
      channel: "app", // stays as first submitted
      readingDate: "2026-11-22",
      submittedBy: resident.id,
      updatedBy: board.id,
    });
    const values = await tx
      .select()
      .from(meterReadings)
      .where(eq(meterReadings.submissionId, id));
    expect(values).toHaveLength(1);
    expect(values[0]).toMatchObject({
      meterId: m.hot_water,
      value: 6,
      correctedBy: board.id,
    });
  });

  test("overview: by staircase, vacant ones not counted as missing", async ({
    tx,
  }) => {
    const { buildingId, staircases } = await createBuilding(tx, {
      staircaseCount: 2,
      floors: 1,
    });
    const user = await createUser(tx);
    const all = await tx
      .select()
      .from(apartments)
      .where(eq(apartments.buildingId, buildingId));
    const inFirst = all.filter((a) => a.staircaseId === staircases[0]!.id);
    const [submitted, vacant] = inFirst.sort((a, b) =>
      a.number.localeCompare(b.number),
    );
    await tx
      .update(apartments)
      .set({ status: "vacant" })
      .where(eq(apartments.id, vacant!.id));
    const m = await metersOf(tx, submitted!.id);
    await saveReadings(tx, {
      apartmentId: submitted!.id,
      period: "2026-11",
      channel: "paper",
      readingDate: "2026-11-27",
      values: new Map([[m.gas, 1]]),
      userId: user.id,
    });

    const [first, second] = await getReadingsOverview(
      tx,
      buildingId,
      "2026-11",
    );
    expect(first?.missing).toBe(0);
    expect(first?.apartments).toEqual([
      {
        id: submitted!.id,
        number: submitted!.number,
        status: "active",
        submission: { channel: "paper", readingDate: "2026-11-27" },
      },
      {
        id: vacant!.id,
        number: vacant!.number,
        status: "vacant",
        submission: null,
      },
    ]);
    expect(second?.missing).toBe(2);
    // Another month: nobody has submitted
    const [octFirst] = await getReadingsOverview(tx, buildingId, "2026-10");
    expect(octFirst?.missing).toBe(1);
  });

  test("apartments by id are sorted by number", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx, {
      floors: 5,
      perFloor: 2,
    });
    const picked = [rows[9]!, rows[1]!, rows[0]!];
    const listed = await listApartmentsByIds(
      tx,
      picked.map((a) => a.id),
    );
    expect(listed.map((a) => a.number)).toEqual(["1", "2", "10"]);
    expect(await listApartmentsByIds(tx, [])).toEqual([]);
  });

  test("the database refuses a bad period, a duplicate and negative values", async ({
    tx,
  }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartmentId = rows[0]!.id;
    const m = await metersOf(tx, apartmentId);
    await expectConstraintError(tx, "reading_submissions_period_format", (sp) =>
      sp.insert(readingSubmissions).values({
        apartmentId,
        period: "2026-13",
        channel: "app",
        readingDate: "2026-11-01",
      }),
    );
    const [s] = await tx
      .insert(readingSubmissions)
      .values({
        apartmentId,
        period: "2026-11",
        channel: "app",
        readingDate: "2026-11-01",
      })
      .returning();
    await expectConstraintError(
      tx,
      "reading_submissions_apartmentId_period_unique",
      (sp) =>
        sp.insert(readingSubmissions).values({
          apartmentId,
          period: "2026-11",
          channel: "paper",
          readingDate: "2026-11-02",
        }),
    );
    await expectConstraintError(tx, "meter_readings_value_not_negative", (sp) =>
      sp
        .insert(meterReadings)
        .values({ submissionId: s!.id, meterId: m.gas, value: -1 }),
    );
    // Sanity: the valid row is there
    const found = await tx
      .select()
      .from(readingSubmissions)
      .where(
        and(
          eq(readingSubmissions.apartmentId, apartmentId),
          eq(readingSubmissions.period, "2026-11"),
        ),
      );
    expect(found).toHaveLength(1);
  });
});
