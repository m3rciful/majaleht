// Import of apartment areas, rooms and shares (phase 1, step 7): reads the
// uploaded file, compares it with the building and applies the changes.
// No permission checks here: the actions check `building.manage`.
import { and, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { apartments } from "@/db/schema";
import {
  parseImportTable,
  type ImportError,
  type ImportValues,
  type ParsedImport,
} from "@/lib/building/import";
import { readTableFile } from "./table-file";

/** Reads an uploaded .xlsx or CSV file into the apartment import. */
export const readImportFile = (file: File): Promise<ParsedImport> =>
  readTableFile(
    file,
    parseImportTable,
    (p) => p.errors[0]?.code !== "noHeader",
  );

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
