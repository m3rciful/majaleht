import { describe, expect, it } from "vitest";
import {
  checkReadings,
  chosenPeriod,
  deadlineOf,
  parseMeterValue,
  periodOf,
  residentWindow,
  shiftPeriod,
  submissionMeta,
} from "./readings";

describe("periods", () => {
  it("month of a date and its neighbours", () => {
    expect(periodOf("2026-11-28")).toBe("2026-11");
    expect(shiftPeriod("2026-12", 1)).toBe("2027-01");
    expect(shiftPeriod("2026-01", -1)).toBe("2025-12");
    expect(shiftPeriod("2026-11", -13)).toBe("2025-10");
  });

  it("a month from the address, not after the current one", () => {
    expect(chosenPeriod("2026-10", "2026-11")).toBe("2026-10");
    expect(chosenPeriod("2026-12", "2026-11")).toBe("2026-11");
    expect(chosenPeriod("2026-13", "2026-11")).toBe("2026-11");
    expect(chosenPeriod(["2026-10"], "2026-11")).toBe("2026-11");
    expect(chosenPeriod(undefined, "2026-11")).toBe("2026-11");
  });

  it("the deadline is the day, or the month's last day", () => {
    expect(deadlineOf("2026-11", 28)).toBe("2026-11-28");
    expect(deadlineOf("2026-11", 31)).toBe("2026-11-30");
    expect(deadlineOf("2026-02", 30)).toBe("2026-02-28");
    expect(deadlineOf("2028-02", 30)).toBe("2028-02-29");
  });

  it("residents submit through the 28th, then wait for the next month", () => {
    expect(residentWindow("2026-11-01", 28)).toEqual({
      open: true,
      period: "2026-11",
      deadline: "2026-11-28",
      daysLeft: 27,
    });
    expect(residentWindow("2026-11-28", 28)).toMatchObject({
      open: true,
      daysLeft: 0,
    });
    expect(residentWindow("2026-11-29", 28)).toEqual({
      open: false,
      period: "2026-11",
      nextPeriod: "2026-12",
      opensOn: "2026-12-01",
    });
    expect(residentWindow("2026-12-31", 28)).toMatchObject({
      open: false,
      nextPeriod: "2027-01",
    });
    // Deadline 31: open every day of the month
    expect(residentWindow("2026-02-28", 31).open).toBe(true);
  });
});

describe("parseMeterValue", () => {
  it("reads comma and point decimals, up to three", () => {
    expect(parseMeterValue(" 123,45 ")).toBe(123.45);
    expect(parseMeterValue("1 234.5")).toBe(1234.5);
    expect(parseMeterValue("7")).toBe(7);
    expect(parseMeterValue("")).toBeNull();
  });

  it("refuses the rest", () => {
    for (const s of ["-1", "1.2345", "abc", "1,2,3", "1e5", "9999999999"]) {
      expect(parseMeterValue(s), s).toBeNaN();
    }
  });
});

describe("checkReadings", () => {
  const meters = [
    { id: "cold", previous: 100, beforePrevious: 95 },
    { id: "hot", previous: 50, beforePrevious: 48 },
    { id: "gas", previous: null, beforePrevious: null },
  ];

  it("keeps filled values, skips empty ones", () => {
    const r = checkReadings({ cold: "104,5", hot: "", gas: "12" }, meters, {
      asBoard: false,
    });
    expect([...r.values]).toEqual([
      ["cold", 104.5],
      ["gas", 12],
    ]);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("less than before: an error for residents, a warning for the board", () => {
    const typed = { cold: "99" };
    expect(checkReadings(typed, meters, { asBoard: false }).errors).toEqual([
      { meterId: "cold", code: "lessThanPrevious", previous: 100 },
    ]);
    const board = checkReadings(typed, meters, { asBoard: true });
    expect(board.errors).toEqual([]);
    expect(board.warnings).toEqual([
      { meterId: "cold", code: "lessThanPrevious", previous: 100 },
    ]);
  });

  it("warns about more than three times last month's usage", () => {
    // cold: usual 5, now 16 → warning; hot: usual 2, now 6 → fine
    const r = checkReadings({ cold: "116", hot: "56" }, meters, {
      asBoard: false,
    });
    expect(r.warnings).toEqual([
      { meterId: "cold", code: "highUsage", usage: 16, usual: 5 },
    ]);
  });

  it("refuses values that are not numbers", () => {
    expect(
      checkReadings({ gas: "12,3456" }, meters, { asBoard: false }).errors,
    ).toEqual([{ meterId: "gas", code: "invalid" }]);
  });
});

describe("submissionMeta", () => {
  const today = "2026-11-28";

  it("residents: the app and today, whatever they send", () => {
    expect(
      submissionMeta(
        { channel: "paper", readingDate: "2026-11-01" },
        { asBoard: false, today },
      ),
    ).toEqual({ ok: true, channel: "app", readingDate: today });
  });

  it("the board: paper by default, the form's date, not in the future", () => {
    expect(
      submissionMeta({ readingDate: "2026-11-25" }, { asBoard: true, today }),
    ).toEqual({ ok: true, channel: "paper", readingDate: "2026-11-25" });
    expect(submissionMeta({}, { asBoard: true, today })).toMatchObject({
      readingDate: today,
    });
    expect(
      submissionMeta({ readingDate: "2026-11-29" }, { asBoard: true, today }),
    ).toEqual({ ok: false });
    expect(
      submissionMeta({ readingDate: "2026-02-30" }, { asBoard: true, today }),
    ).toEqual({ ok: false });
  });
});
