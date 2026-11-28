import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import type { Tx } from "@/db/client";
import { apartments, meters, readingSubmissions } from "@/db/schema";
import { parseReadingsTable } from "@/lib/readings-file";
import { dbTest as test } from "@/test/db";
import { createBuilding, createUser } from "@/test/factories";
import {
  getApartmentReadings,
  getReadingHistory,
  saveReadings,
} from "./readings";
import {
  applyReadingsImport,
  getReadingsExport,
  previewReadingsImport,
} from "./readings-file";

const TODAY = "2026-11-28";

async function metersOf(tx: Tx, apartmentId: string) {
  const rows = await tx
    .select({ id: meters.id, type: meters.type })
    .from(meters)
    .where(eq(meters.apartmentId, apartmentId));
  return Object.fromEntries(rows.map((m) => [m.type, m.id])) as Record<
    "cold_water" | "hot_water" | "gas",
    string
  >;
}

const file = (lines: string[][]) => parseReadingsTable(lines, TODAY);

describe("readings import", () => {
  test("new months, changed values, kept cells and warnings", async ({
    tx,
  }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    const [a1, a2] = rows;
    const user = await createUser(tx);
    const m1 = await metersOf(tx, a1!.id);
    // Stored: apartment 1, October 2024
    await saveReadings(tx, {
      apartmentId: a1!.id,
      period: "2024-10",
      channel: "paper",
      readingDate: "2024-10-25",
      values: new Map([
        [m1.cold_water, 100],
        [m1.hot_water, 50],
      ]),
      userId: user.id,
    });

    const preview = await previewReadingsImport(
      tx,
      buildingId,
      file([
        ["apartment", "period", "cold_water", "hot_water", "gas"],
        ["1", "2024-10", "101", "", ""], // changes cold, keeps hot
        ["1", "2024-11", "99", "52", ""], // cold below October: warning
        [a2!.number, "2024-11", "5", "", "7"],
        ["99", "2024-11", "1", "", ""],
      ]),
      28,
    );
    expect(preview.errors).toEqual([{ line: 5, code: "unknownApartment" }]);
    expect(preview.unchanged).toBe(0);
    expect(
      preview.changes.map((c) => [c.number, c.period, c.isNew, c.readingDate]),
    ).toEqual([
      ["1", "2024-10", false, "2024-10-25"],
      ["1", "2024-11", true, "2024-11-28"],
      [a2!.number, "2024-11", true, "2024-11-28"],
    ]);
    expect(preview.changes[0]?.changed).toEqual([
      { meterId: m1.cold_water, type: "cold_water", before: 100, after: 101 },
    ]);
    expect(preview.warnings).toEqual([
      { line: 3, field: "cold_water", code: "lessThanPrevious", previous: 101 },
    ]);

    await applyReadingsImport(tx, buildingId, preview.changes, user.id);
    const oct = await getApartmentReadings(tx, a1!.id, "2024-10");
    expect(oct.meters.map((m) => m.current)).toEqual([101, 50, null]);
    expect(oct.submission?.channel).toBe("paper"); // stays as first stored
    const nov = await getApartmentReadings(tx, a1!.id, "2024-11");
    expect(nov.submission).toMatchObject({
      channel: "import",
      readingDate: "2024-11-28",
    });

    // The same file again: nothing changes
    const again = await previewReadingsImport(
      tx,
      buildingId,
      file([
        ["apartment", "period", "cold_water"],
        ["1", "2024-10", "101"],
      ]),
      28,
    );
    expect(again.changes).toEqual([]);
    expect(again.unchanged).toBe(1);
  });

  test("an apartment without that meter, or with two of a type", async ({
    tx,
  }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    const [a1, a2] = rows;
    await tx.delete(meters).where(eq(meters.apartmentId, a1!.id));
    await tx
      .insert(meters)
      .values({ apartmentId: a2!.id, type: "cold_water", location: "kitchen" });
    const preview = await previewReadingsImport(
      tx,
      buildingId,
      file([
        ["apartment", "period", "cold water"],
        [a1!.number, "2024-01", "1"],
        [a2!.number, "2024-01", "1"],
      ]),
      28,
    );
    expect(preview.errors).toEqual([
      { line: 2, field: "cold_water", code: "noMeter" },
      { line: 3, field: "cold_water", code: "severalMeters" },
    ]);
    expect(preview.changes).toEqual([]);
  });

  test("apply refuses apartments of another building", async ({ tx }) => {
    const a = await createBuilding(tx);
    const b = await createBuilding(tx);
    const user = await createUser(tx);
    const preview = await previewReadingsImport(
      tx,
      b.buildingId,
      file([
        ["apartment", "period", "gas"],
        ["1", "2024-01", "3"],
      ]),
      28,
    );
    await expect(
      applyReadingsImport(tx, a.buildingId, preview.changes, user.id),
    ).rejects.toThrow("Apartment of another building");
  });
});

describe("readings export and history", () => {
  test("one row per apartment with previous value and usage", async ({
    tx,
  }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    const [a1, a2] = rows;
    const user = await createUser(tx);
    await tx
      .update(apartments)
      .set({ status: "vacant" })
      .where(eq(apartments.id, a2!.id));
    const m = await metersOf(tx, a1!.id);
    for (const [period, cold, gas] of [
      ["2026-09", 90, 10],
      ["2026-10", 95.5, 12],
      ["2026-11", 100, null],
    ] as const) {
      await saveReadings(tx, {
        apartmentId: a1!.id,
        period,
        channel: "app",
        readingDate: `${period}-20`,
        values: new Map<string, number>([
          [m.cold_water, cold],
          ...(gas === null ? [] : ([[m.gas, gas]] as [string, number][])),
        ]),
        userId: user.id,
      });
    }

    const { types, rows: out } = await getReadingsExport(
      tx,
      buildingId,
      "2026-11",
    );
    expect(types).toEqual(["cold_water", "hot_water", "gas"]);
    expect(out).toHaveLength(4);
    expect(out[0]).toEqual({
      number: "1",
      staircase: 1,
      vacant: false,
      period: "2026-11",
      readingDate: "2026-11-20",
      channel: "app",
      meters: {
        cold_water: { current: 100, previous: 95.5, usage: 4.5 },
        hot_water: { current: null, previous: null, usage: null },
        gas: { current: null, previous: 12, usage: null },
      },
    });
    expect(out[1]).toMatchObject({ vacant: true, channel: null });

    const history = await getReadingHistory(tx, a1!.id);
    expect(history.meters.map((x) => x.type)).toEqual([
      "cold_water",
      "hot_water",
      "gas",
    ]);
    expect(history.months.map((x) => x.period)).toEqual([
      "2026-11",
      "2026-10",
      "2026-09",
    ]);
    expect(history.months[0]?.values[m.cold_water]).toEqual({
      value: 100,
      usage: 4.5,
    });
    expect(history.months[1]?.values[m.gas]).toEqual({ value: 12, usage: 2 });
    expect(history.months[2]?.values[m.cold_water]?.usage).toBeNull();
  });

  test("a replaced meter keeps its history", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx);
    const apartmentId = rows[0]!.id;
    const user = await createUser(tx);
    const m = await metersOf(tx, apartmentId);
    await saveReadings(tx, {
      apartmentId,
      period: "2025-01",
      channel: "app",
      readingDate: "2025-01-20",
      values: new Map([[m.gas, 5]]),
      userId: user.id,
    });
    await tx
      .update(meters)
      .set({ isActive: false })
      .where(eq(meters.id, m.gas));
    const history = await getReadingHistory(tx, apartmentId);
    expect(history.meters.map((x) => x.id)).toContain(m.gas);
    const [sub] = await tx
      .select()
      .from(readingSubmissions)
      .where(eq(readingSubmissions.apartmentId, apartmentId));
    expect(sub?.period).toBe("2025-01");
  });
});
