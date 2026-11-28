// Reading an uploaded table (.xlsx or CSV) for the imports. The caller's
// `parse` turns rows of cells into its own result.
import { readSheet } from "read-excel-file/node";
import { parseCsv } from "@/lib/building/import";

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
 * tried too, and the first decoding whose result `recognized` accepts wins.
 */
export async function readTableFile<T>(
  file: File,
  parse: (rows: string[][]) => T,
  recognized: (result: T) => boolean,
): Promise<T> {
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
    return parse(rows.map((r) => r.map(cellText)));
  }

  let first: T | undefined;
  for (const encoding of ["utf-8", "windows-1257", "windows-1251"]) {
    let text: string;
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      continue; // not this encoding
    }
    if (text.includes("\0")) throw new ImportFileError("unreadable");
    const parsed = parse(parseCsv(text));
    first ??= parsed;
    if (recognized(parsed)) return parsed;
  }
  if (first === undefined) throw new ImportFileError("unreadable");
  return first;
}
