// Import of apartment areas, rooms and shares from a table (phase 1, step 7).
// Pure: the server reads the file into rows of strings (CSV or Excel), this
// module finds the header, checks the values and returns what to change.
// An empty cell means "leave as it is", never "clear".
import { parseDecimal } from "./apartment";

type ImportField =
  | "number"
  | "rooms"
  | "areaM2"
  | "share"
  | "shareNumerator"
  | "shareDenominator";

/** Names of an apartment number column (normalized, see `normHeader`). */
export const APARTMENT_HEADERS = [
  "number",
  "apartment",
  "apartmentnumber",
  "apt",
  "nr",
  "no",
  "korter",
  "korterinr",
  "korterinumber",
  "квартира",
  "номер",
  "номерквартиры",
  "№",
  "кв",
];

// Header names as people write them in en / et / ru, normalized (see `normHeader`)
const HEADERS: Record<ImportField, string[]> = {
  number: APARTMENT_HEADERS,
  rooms: [
    "rooms",
    "toad",
    "toaarv",
    "tubadearv",
    "комнаты",
    "комнат",
    "числокомнат",
    "количествокомнат",
  ],
  areaM2: ["area", "pind", "pindala", "üldpind", "площадь"],
  share: ["share", "osa", "kaasomandiosa", "доля"],
  shareNumerator: [
    "sharenumerator",
    "numerator",
    "lugeja",
    "osalugeja",
    "числитель",
    "долячислитель",
  ],
  shareDenominator: [
    "sharedenominator",
    "denominator",
    "nimetaja",
    "osanimetaja",
    "знаменатель",
    "долязнаменатель",
  ],
};

/** "Area, m²" → "aream2"; "Korteri nr." → "korterinr". */
export const normHeader = (s: string) =>
  s
    .toLowerCase()
    .replace(/²/g, "2")
    .replace(/[^\p{L}\p{N}№]/gu, "");

function headerField(cell: string): ImportField | null {
  // A unit after the name does not matter: "Pindala, m²", "Area (sq m)"
  const n = normHeader(cell).replace(/(m2|м2|sqm|кв?м)$/, "");
  if (n === "") return null;
  for (const [field, names] of Object.entries(HEADERS)) {
    if (names.includes(n)) return field as ImportField;
  }
  return null;
}

/**
 * Splits CSV text into rows. The delimiter (";", "," or tab) is the one most
 * common in the first lines; quotes may hold delimiters and line breaks.
 */
export function parseCsv(text: string): string[][] {
  const body = text.replace(/^﻿/, "");
  const sample = body.split(/\r?\n/).slice(0, 10).join("\n");
  const count = (d: string) => sample.split(d).length;
  const delimiter = [";", "\t", ","].reduce((a, b) =>
    count(b) > count(a) ? b : a,
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"' && cell === "") {
      quoted = true;
    } else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && body[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += c;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export type ImportValues = {
  rooms?: number;
  areaM2?: number;
  shareNumerator?: number;
  shareDenominator?: number;
};

type ImportRow = {
  /** Line in the file, from 1 (as a spreadsheet shows it). */
  line: number;
  number: string;
  values: ImportValues;
};

type ImportErrorCode =
  | "noHeader"
  | "noColumns"
  | "noRows"
  | "missingNumber"
  | "duplicate"
  | "invalid"
  | "shareIncomplete"
  | "unknownApartment";

export type ImportError = {
  /** Absent for errors about the whole file. */
  line?: number;
  field?: Exclude<ImportField, "number">;
  code: ImportErrorCode;
};

export type ParsedImport = {
  /** Value columns found in the header. */
  fields: Exclude<ImportField, "number">[];
  rows: ImportRow[];
  errors: ImportError[];
};

const MAX_INT = 1_000_000_000;
const isInt = (n: number | null, min: number, max: number) =>
  n !== null && Number.isInteger(n) && n >= min && n <= max;

/** Reads rows of cells: finds the header in the first lines, checks values. */
export function parseImportTable(table: string[][]): ParsedImport {
  // The header may have a title above it
  const headerIndex = table
    .slice(0, 10)
    .findIndex((r) => r.some((c) => headerField(c) === "number"));
  if (headerIndex < 0) {
    return { fields: [], rows: [], errors: [{ code: "noHeader" }] };
  }
  const columns = new Map<ImportField, number>();
  table[headerIndex]!.forEach((cell, i) => {
    const field = headerField(cell);
    if (field && !columns.has(field)) columns.set(field, i);
  });
  const fields = [...columns.keys()].filter((f) => f !== "number");
  if (fields.length === 0) {
    return { fields, rows: [], errors: [{ code: "noColumns" }] };
  }

  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  const seen = new Set<string>();
  table.slice(headerIndex + 1).forEach((cells, i) => {
    const line = headerIndex + i + 2;
    const get = (f: ImportField) => {
      const index = columns.get(f);
      return index === undefined ? "" : (cells[index] ?? "").trim();
    };
    if (cells.every((c) => c.trim() === "")) return;

    const number = get("number");
    if (number === "") {
      errors.push({ line, code: "missingNumber" });
      return;
    }
    const key = number.toLowerCase();
    if (seen.has(key)) {
      errors.push({ line, code: "duplicate" });
      return;
    }
    seen.add(key);

    const values: ImportValues = {};
    let ok = true;
    const fail = (field: ImportError["field"], code: ImportErrorCode) => {
      errors.push({ line, field, code });
      ok = false;
    };

    const rooms = get("rooms");
    if (rooms !== "") {
      const n = parseDecimal(rooms);
      if (isInt(n, 1, 20)) values.rooms = n!;
      else fail("rooms", "invalid");
    }

    const area = get("areaM2");
    if (area !== "") {
      const n = parseDecimal(area);
      // At most two decimals (numeric(8,2)); checked on the text
      if (n !== null && n > 0 && n < 1_000_000 && !/[.,]\d{3,}$/.test(area))
        values.areaM2 = n;
      else fail("areaM2", "invalid");
    }

    // A share as "543/40000" in one column, or in two columns
    let numText = get("shareNumerator");
    let denText = get("shareDenominator");
    let shareField: ImportError["field"] = "shareNumerator";
    const share = get("share");
    if (share !== "" && numText === "" && denText === "") {
      const parts = share.split("/");
      if (parts.length !== 2) {
        fail("share", "invalid");
      } else {
        [numText, denText] = [parts[0]!.trim(), parts[1]!.trim()];
        shareField = "share";
      }
    }
    if ((numText === "") !== (denText === "")) {
      fail(shareField, "shareIncomplete");
    } else if (numText !== "") {
      const num = parseDecimal(numText);
      const den = parseDecimal(denText);
      if (isInt(num, 0, MAX_INT) && isInt(den, 1, MAX_INT) && num! <= den!) {
        values.shareNumerator = num!;
        values.shareDenominator = den!;
      } else {
        fail(shareField, "invalid");
      }
    }

    if (ok) rows.push({ line, number, values });
  });

  if (rows.length === 0 && errors.length === 0) errors.push({ code: "noRows" });
  return { fields, rows, errors };
}

type TemplateRow = {
  number: string;
  rooms: number | null;
  areaM2: number | null;
  shareNumerator: number | null;
  shareDenominator: number | null;
};

/**
 * The current values as a CSV file to fill in and import back. English uses
 * "," and a decimal point, Estonian and Russian ";" and a decimal comma (what
 * Excel expects in those locales). Starts with a BOM so Excel reads UTF-8.
 */
export function apartmentsToCsv(
  rows: TemplateRow[],
  decimalComma: boolean,
): string {
  return csvFile(
    [
      ["number", "rooms", "area_m2", "share_numerator", "share_denominator"],
      ...rows.map((r) => [
        r.number,
        r.rooms,
        r.areaM2,
        r.shareNumerator,
        r.shareDenominator,
      ]),
    ],
    decimalComma,
  );
}

/**
 * Rows as a CSV file for Excel: English uses "," and a decimal point,
 * Estonian and Russian ";" and a decimal comma. Starts with a BOM so Excel
 * reads UTF-8.
 */
export function csvFile(
  rows: (string | number | null)[][],
  decimalComma: boolean,
): string {
  const sep = decimalComma ? ";" : ",";
  const cell = (v: string | number | null) => {
    if (v === null) return "";
    if (typeof v === "number")
      return decimalComma ? String(v).replace(".", ",") : String(v);
    return /[";,\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return (
    "\uFEFF" + rows.map((r) => r.map(cell).join(sep)).join("\r\n") + "\r\n"
  );
}
