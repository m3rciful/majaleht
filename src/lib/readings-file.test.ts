import { describe, expect, it } from "vitest";
import {
  parseDate,
  parsePeriod,
  parseReadingsTable,
  readingsToCsv,
} from "./readings-file";
import { parseCsv } from "./building/import";

const TODAY = "2026-11-28";

describe("periods and dates in files", () => {
  it("reads common ways to write a month", () => {
    expect(parsePeriod("2024-03")).toBe("2024-03");
    expect(parsePeriod("2024-3")).toBe("2024-03");
    expect(parsePeriod("03.2024")).toBe("2024-03");
    expect(parsePeriod("3/2024")).toBe("2024-03");
    expect(parsePeriod("2024-03-25")).toBe("2024-03"); // an Excel date
    expect(parsePeriod("25.03.2024")).toBe("2024-03");
    for (const s of ["2024-13", "13.2024", "March 2024", ""]) {
      expect(parsePeriod(s), s).toBeNull();
    }
  });

  it("reads ISO and Estonian dates", () => {
    expect(parseDate("2024-03-25")).toBe("2024-03-25");
    expect(parseDate("5.3.2024")).toBe("2024-03-05");
    expect(parseDate("30.02.2024")).toBeNull();
  });
});

describe("parseReadingsTable", () => {
  it("finds the header in any language, ignores other columns", () => {
    const parsed = parseReadingsTable(
      parseCsv(
        [
          "Näidud 2024",
          "Korter;Kuu;Külm vesi;Soe vesi;Gaas;Märkus",
          "1;03.2024;123,5;45;;tühi gaas",
          "2;2024-03;10;;7,25;",
          "",
        ].join("\n"),
      ),
      TODAY,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.types).toEqual(["cold_water", "hot_water", "gas"]);
    expect(parsed.rows).toEqual([
      {
        line: 3,
        number: "1",
        period: "2024-03",
        readingDate: null,
        values: { cold_water: 123.5, hot_water: 45 },
      },
      {
        line: 4,
        number: "2",
        period: "2024-03",
        readingDate: null,
        values: { cold_water: 10, gas: 7.25 },
      },
    ]);
  });

  it("reads back its own export", () => {
    const csv = readingsToCsv(
      [
        {
          number: "12",
          staircase: 2,
          vacant: false,
          period: "2026-10",
          readingDate: "2026-10-20",
          channel: "app",
          meters: { cold_water: { previous: 95, current: 100.5, usage: 5.5 } },
        },
      ],
      ["cold_water", "gas"],
      true,
    );
    expect(csv.startsWith("﻿apartment;staircase;vacant;period;")).toBe(true);
    expect(csv).toContain("12;2;;2026-10;2026-10-20;app;100,5;95;5,5;;;");
    const parsed = parseReadingsTable(parseCsv(csv), TODAY);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toEqual([
      {
        line: 2,
        number: "12",
        period: "2026-10",
        readingDate: "2026-10-20",
        values: { cold_water: 100.5 },
      },
    ]);
  });

  it("reports bad lines and keeps the good ones", () => {
    const parsed = parseReadingsTable(
      [
        ["apartment", "month", "date", "cold water", "gas"],
        ["", "2024-01", "", "1", ""],
        ["1", "January", "", "1", ""],
        ["1", "2026-12", "", "1", ""],
        ["1", "2024-01", "", "1", ""],
        ["1", "01.2024", "", "2", ""],
        ["2", "2024-01", "2027-01-01", "1", ""],
        ["3", "2024-01", "", "abc", ""],
        ["4", "2024-01", "", "", ""],
      ],
      TODAY,
    );
    expect(parsed.rows.map((r) => r.line)).toEqual([5]);
    expect(parsed.errors).toEqual([
      { line: 2, code: "missingNumber" },
      { line: 3, code: "badPeriod" },
      { line: 4, code: "futurePeriod" },
      { line: 6, code: "duplicate" },
      { line: 7, code: "badDate" },
      { line: 8, field: "cold_water", code: "invalid" },
      { line: 9, code: "noValues" },
    ]);
  });

  it("needs an apartment, a month and a meter column", () => {
    expect(parseReadingsTable([["foo"]], TODAY).errors).toEqual([
      { code: "noHeader" },
    ]);
    expect(parseReadingsTable([["квартира", "газ"]], TODAY).errors).toEqual([
      { code: "noPeriodColumn" },
    ]);
    expect(parseReadingsTable([["квартира", "месяц"]], TODAY).errors).toEqual([
      { code: "noMeterColumns" },
    ]);
    expect(
      parseReadingsTable([["квартира", "месяц", "газ"]], TODAY).errors,
    ).toEqual([{ code: "noRows" }]);
  });
});
