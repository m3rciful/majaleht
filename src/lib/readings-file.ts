// The readings file (docs/data-model.md, "Счётчики и показания"): one row
// per apartment and month, one column per meter type. The export for the
// accountant uses it with extra columns (previous value, usage), and the
// board can import it back, or the archive of old paper forms in the same
// shape. Pure: the server reads the file into rows of strings.
import { METER_TYPES, type MeterType } from "@/db/schema/enums";
import { APARTMENT_HEADERS, csvFile, normHeader } from "./building/import";
import { isRealDate } from "./dates";
import { isPeriod, parseMeterValue, type Period } from "./readings";

// Header names in en / et / ru, normalized (`normHeader`)
const PERIOD_HEADERS = ["period", "month", "kuu", "periood", "месяц", "период"];
const DATE_HEADERS = [
  "readingdate",
  "date",
  "kuupäev",
  "näidukuupäev",
  "дата",
  "датапоказаний",
];
const METER_HEADERS: Record<MeterType, string[]> = {
  cold_water: ["coldwater", "cold", "külmvesi", "холоднаявода", "хвс", "хв"],
  hot_water: [
    "hotwater",
    "hot",
    "soojvesi",
    "soevesi",
    "горячаявода",
    "гвс",
    "гв",
  ],
  gas: ["gas", "gaas", "газ"],
  heat: ["heat", "soojus", "тепло", "отопление"],
  electricity: ["electricity", "elekter", "электричество", "электроэнергия"],
};

type Column = "number" | "period" | "readingDate" | MeterType;

function headerColumn(cell: string): Column | null {
  const n = normHeader(cell);
  if (n === "") return null;
  if (APARTMENT_HEADERS.includes(n)) return "number";
  if (PERIOD_HEADERS.includes(n)) return "period";
  if (DATE_HEADERS.includes(n)) return "readingDate";
  for (const type of METER_TYPES) {
    if (METER_HEADERS[type].includes(n)) return type;
  }
  return null;
}

const pad = (n: string) => n.padStart(2, "0");

/** "2024-03", "2024-3", "03.2024", "3/2024" or a date in that month. */
export function parsePeriod(text: string): Period | null {
  const s = text.trim();
  let m = /^(\d{4})-(\d{1,2})$/.exec(s);
  if (m) return checked(`${m[1]}-${pad(m[2]!)}`);
  m = /^(\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return checked(`${m[2]}-${pad(m[1]!)}`);
  const date = parseDate(s);
  return date ? date.slice(0, 7) : null;
}

const checked = (p: string) => (isPeriod(p) ? p : null);

/** "2024-03-25", "25.03.2024" or "25.3.2024" → "2024-03-25". */
export function parseDate(text: string): string | null {
  const s = text.trim();
  let iso: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) iso = s;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) iso = `${m[3]}-${pad(m[2]!)}-${pad(m[1]!)}`;
  return iso && isRealDate(iso) ? iso : null;
}

type ReadingsFileRow = {
  /** Line in the file, from 1 (as a spreadsheet shows it). */
  line: number;
  number: string;
  period: Period;
  readingDate: string | null;
  /** Only filled cells: an empty cell leaves the stored value. */
  values: Partial<Record<MeterType, number>>;
};

type FileErrorCode =
  | "noHeader"
  | "noPeriodColumn"
  | "noMeterColumns"
  | "noRows"
  | "missingNumber"
  | "badPeriod"
  | "futurePeriod"
  | "badDate"
  | "duplicate"
  | "invalid"
  | "noValues"
  // Found when comparing with the building (src/server/readings-file.ts)
  | "unknownApartment"
  | "noMeter"
  | "severalMeters";

export type ReadingsFileError = {
  /** Absent for errors about the whole file. */
  line?: number;
  field?: MeterType;
  code: FileErrorCode;
};

export type ParsedReadingsFile = {
  /** Meter columns found in the header. */
  types: MeterType[];
  rows: ReadingsFileRow[];
  errors: ReadingsFileError[];
};

/**
 * Reads rows of cells: finds the header in the first lines (apartment,
 * month, meter types; other columns are ignored) and checks the values.
 * Months after `today`'s and dates after `today` are refused.
 */
export function parseReadingsTable(
  table: string[][],
  today: string,
): ParsedReadingsFile {
  const headerIndex = table
    .slice(0, 10)
    .findIndex((r) => r.some((c) => headerColumn(c) === "number"));
  if (headerIndex < 0) {
    return { types: [], rows: [], errors: [{ code: "noHeader" }] };
  }
  const columns = new Map<Column, number>();
  table[headerIndex]!.forEach((cell, i) => {
    const column = headerColumn(cell);
    if (column && !columns.has(column)) columns.set(column, i);
  });
  const types = METER_TYPES.filter((t) => columns.has(t));
  if (!columns.has("period")) {
    return { types, rows: [], errors: [{ code: "noPeriodColumn" }] };
  }
  if (types.length === 0) {
    return { types, rows: [], errors: [{ code: "noMeterColumns" }] };
  }

  const rows: ReadingsFileRow[] = [];
  const errors: ReadingsFileError[] = [];
  const seen = new Set<string>();
  const thisMonth = today.slice(0, 7);
  table.slice(headerIndex + 1).forEach((cells, i) => {
    const line = headerIndex + i + 2;
    const get = (c: Column) => {
      const index = columns.get(c);
      return index === undefined ? "" : (cells[index] ?? "").trim();
    };
    if (cells.every((c) => c.trim() === "")) return;
    const number = get("number");
    if (number === "") {
      errors.push({ line, code: "missingNumber" });
      return;
    }
    const period = parsePeriod(get("period"));
    if (!period) {
      errors.push({ line, code: "badPeriod" });
      return;
    }
    if (period > thisMonth) {
      errors.push({ line, code: "futurePeriod" });
      return;
    }
    const key = `${number.toLowerCase()} ${period}`;
    if (seen.has(key)) {
      errors.push({ line, code: "duplicate" });
      return;
    }
    seen.add(key);

    let ok = true;
    const dateText = get("readingDate");
    const readingDate = dateText === "" ? null : parseDate(dateText);
    if (dateText !== "" && (!readingDate || readingDate > today)) {
      errors.push({ line, code: "badDate" });
      ok = false;
    }
    const values: ReadingsFileRow["values"] = {};
    for (const type of types) {
      const value = parseMeterValue(get(type));
      if (value === null) continue;
      if (Number.isNaN(value)) {
        errors.push({ line, field: type, code: "invalid" });
        ok = false;
      } else {
        values[type] = value;
      }
    }
    if (!ok) return;
    if (Object.keys(values).length === 0) {
      errors.push({ line, code: "noValues" });
      return;
    }
    rows.push({ line, number, period, readingDate, values });
  });

  if (rows.length === 0 && errors.length === 0) errors.push({ code: "noRows" });
  return { types, rows, errors };
}

export type ExportRow = {
  number: string;
  staircase: number;
  vacant: boolean;
  period: Period;
  readingDate: string | null;
  channel: string | null;
  /** By meter type; several meters of one type are added up. */
  meters: Partial<
    Record<
      MeterType,
      { previous: number | null; current: number | null; usage: number | null }
    >
  >;
};

/**
 * The export as CSV (temporary format, docs/roadmap.md Р6): the columns the
 * import reads, then previous value and usage per meter type.
 */
export function readingsToCsv(
  rows: ExportRow[],
  types: MeterType[],
  decimalComma: boolean,
): string {
  const header = [
    "apartment",
    "staircase",
    "vacant",
    "period",
    "reading_date",
    "channel",
    ...types.flatMap((t) => [t, `${t}_previous`, `${t}_usage`]),
  ];
  return csvFile(
    [
      header,
      ...rows.map((r) => [
        r.number,
        r.staircase,
        r.vacant ? "yes" : "",
        r.period,
        r.readingDate,
        r.channel,
        ...types.flatMap((t) => {
          const m = r.meters[t];
          return [m?.current ?? null, m?.previous ?? null, m?.usage ?? null];
        }),
      ]),
    ],
    decimalComma,
  );
}
