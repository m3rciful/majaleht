// Import of apartment areas, rooms and shares (phase 1, step 7): reads the
// uploaded file, compares it with the building and applies the changes.
// No permission checks here: the actions check `building.manage`.
import { and, eq, inArray } from "drizzle-orm";
import { readSheet } from "read-excel-file/node";
import type { DbOrTx } from "@/db/client";
import { apartments } from "@/db/schema";
import {
  parseCsv,
  parseImportTable,
  type ImportError,
  type ImportValues,
  type ParsedImport,
} from "@/lib/building/import";

/** Larger files are refused before reading. */
export const MAX_IMPORT_BYTES = 512 * 1024;

export class ImportFileError extends Error {
  constructor(readonly code: "tooLarge" | "unreadable") {
    super(code);
  }
}

/** Excel stores numbers as floats: 54.3 may come as 54.300000000000004. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(Number(value.toFixed(6)));
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

/**
 * Reads an .xlsx (first sheet) or a CSV file. CSV in UTF-8 is expected;
 * files saved by Excel in Estonian or Russian Windows (cp1257, cp1251) are
 * tried too, and the decoding whose header is recognized wins.
 */
export async function readImportFile(file: File): Promise<ParsedImport> {
  if (file.size > MAX_IMPORT_BYTES) throw new ImportFileError("tooLarge");
  const bytes = Buffer.from(await file.arrayBuffer());

  // .xlsx is a zip archive: "PK"
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let rows: unknown[][];
    try {
      rows = await readSheet(bytes);
    } catch {
      throw new ImportFileError("unreadable");
    }
    return parseImportTable(rows.map((r) => r.map(cellText)));
  }

  let first: ParsedImport | undefined;
  for (const encoding of ["utf-8", "windows-1257", "windows-1251"]) {
    let text: string;
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      continue; // not this encoding
    }
    if (text.includes("\0")) throw new ImportFileError("unreadable");
    const parsed = parseImportTable(parseCsv(text));
    first ??= parsed;
    if (parsed.errors[0]?.code !== "noHeader") return parsed;
  }
  if (!first) throw new ImportFileError("unreadable");
  return first;
}

type Current = {
  rooms: number | null;
  areaM2: number | null;
  shareNumerator: number | null;
  shareDenominator: number | null;
};

export type ImportChange = {
  apartmentId: string;
  number: string;
  before: Current;
  /** Only the values that change. */
  after: ImportValues;
};

export type ImportPreview = {
  changes: ImportChange[];
  /** Rows that match the database already. */
  unchanged: number;
  errors: ImportError[];
};

/** What the file would change in the building; unknown numbers are errors. */
export async function previewApartmentImport(
  db: DbOrTx,
  buildingId: string,
  parsed: ParsedImport,
): Promise<ImportPreview> {
  const rows = await db
    .select({
      id: apartments.id,
      number: apartments.number,
      rooms: apartments.rooms,
      areaM2: apartments.areaM2,
      shareNumerator: apartments.shareNumerator,
      shareDenominator: apartments.shareDenominator,
    })
    .from(apartments)
    .where(eq(apartments.buildingId, buildingId));
  const byNumber = new Map(rows.map((r) => [r.number.toLowerCase(), r]));

  const errors = [...parsed.errors];
  const changes: ImportChange[] = [];
  let unchanged = 0;
  for (const row of parsed.rows) {
    const current = byNumber.get(row.number.toLowerCase());
    if (!current) {
      errors.push({ line: row.line, code: "unknownApartment" });
      continue;
    }
    const after = Object.fromEntries(
      Object.entries(row.values).filter(
        ([key, value]) => current[key as keyof ImportValues] !== value,
      ),
    ) as ImportValues;
    if (Object.keys(after).length === 0) {
      unchanged++;
      continue;
    }
    const { id, number, ...before } = current;
    changes.push({ apartmentId: id, number, before, after });
  }
  errors.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { changes, unchanged, errors };
}

/** Applies the changes of a preview in one transaction. */
export async function applyApartmentImport(
  db: DbOrTx,
  buildingId: string,
  changes: ImportChange[],
): Promise<void> {
  await db.transaction(async (tx) => {
    // Every apartment must belong to the building
    const ids = changes.map((c) => c.apartmentId);
    const found = await tx
      .select({ id: apartments.id })
      .from(apartments)
      .where(
        and(eq(apartments.buildingId, buildingId), inArray(apartments.id, ids)),
      );
    if (found.length !== new Set(ids).size) {
      throw new Error("Apartment of another building");
    }
    for (const change of changes) {
      await tx
        .update(apartments)
        .set(change.after)
        .where(eq(apartments.id, change.apartmentId));
    }
  });
}
