import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { apartments } from "@/db/schema";
import { parseImportTable } from "@/lib/building/import";
import { dbTest as test } from "@/test/db";
import { createBuilding } from "@/test/factories";
import {
  applyApartmentImport,
  previewApartmentImport,
} from "./apartment-import";

describe("apartment import", () => {
  test("previews the changes, then applies them", async ({ tx }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    await tx
      .update(apartments)
      .set({ areaM2: 50, rooms: 2 })
      .where(eq(apartments.id, rows[1]!.id));

    const parsed = parseImportTable([
      ["number", "rooms", "area", "share"],
      ["1", "1", "32,5", "325/10000"],
      ["2", "2", "50", ""], // as in the database
      ["99", "1", "", ""],
    ]);
    const preview = await previewApartmentImport(tx, buildingId, parsed);
    expect(preview.errors).toEqual([{ line: 4, code: "unknownApartment" }]);
    expect(preview.unchanged).toBe(1);
    expect(preview.changes).toEqual([
      {
        apartmentId: rows[0]!.id,
        number: "1",
        before: {
          rooms: null,
          areaM2: null,
          shareNumerator: null,
          shareDenominator: null,
        },
        after: {
          rooms: 1,
          areaM2: 32.5,
          shareNumerator: 325,
          shareDenominator: 10000,
        },
      },
    ]);

    await applyApartmentImport(tx, buildingId, preview.changes);
    const [saved] = await tx
      .select({
        rooms: apartments.rooms,
        areaM2: apartments.areaM2,
        shareNumerator: apartments.shareNumerator,
      })
      .from(apartments)
      .where(eq(apartments.id, rows[0]!.id));
    expect(saved).toEqual({ rooms: 1, areaM2: 32.5, shareNumerator: 325 });
  });

  test("never touches another building", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const other = await createBuilding(tx);
    await expect(
      applyApartmentImport(tx, buildingId, [
        {
          apartmentId: other.apartments[0]!.id,
          number: "1",
          before: {
            rooms: null,
            areaM2: null,
            shareNumerator: null,
            shareDenominator: null,
          },
          after: { rooms: 3 },
        },
      ]),
    ).rejects.toThrow("Apartment of another building");
  });
});
