import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { readImportFile } from "./apartment-import";
import { ImportFileError, MAX_IMPORT_BYTES } from "./table-file";

const file = (
  bytes: Uint8Array<ArrayBuffer> | string,
  name = "apartments.csv",
) => new File([bytes], name);

describe("readImportFile", () => {
  it("reads the first sheet of an Excel file, rounding float noise", async () => {
    const xlsx = await readFile("e2e/fixtures/apartments.xlsx");
    const parsed = await readImportFile(file(xlsx, "apartments.xlsx"));
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toEqual({
      line: 2,
      number: "1",
      values: {
        rooms: 2,
        areaM2: 54.3,
        shareNumerator: 543,
        shareDenominator: 40000,
      },
    });
  });

  it("reads CSV in UTF-8 and in the Windows code pages of Excel", async () => {
    const utf8 = await readImportFile(file("Квартира;Площадь\n1;54,3\n"));
    expect(utf8.rows).toEqual([
      { line: 2, number: "1", values: { areaM2: 54.3 } },
    ]);

    // "Квартира;Площадь" in cp1251
    const cp1251 = Uint8Array.from([
      0xca, 0xe2, 0xe0, 0xf0, 0xf2, 0xe8, 0xf0, 0xe0, 0x3b, 0xcf, 0xeb, 0xee,
      0xf9, 0xe0, 0xe4, 0xfc, 0x0a, 0x31, 0x3b, 0x35, 0x34, 0x0a,
    ]);
    expect((await readImportFile(file(cp1251))).rows).toEqual([
      { line: 2, number: "1", values: { areaM2: 54 } },
    ]);

    // "Üldpind" in cp1257
    const cp1257 = Uint8Array.from([
      0x6e, 0x72, 0x3b, 0xdc, 0x6c, 0x64, 0x70, 0x69, 0x6e, 0x64, 0x0a, 0x32,
      0x3b, 0x34, 0x38, 0x0a,
    ]);
    expect((await readImportFile(file(cp1257))).rows).toEqual([
      { line: 2, number: "2", values: { areaM2: 48 } },
    ]);
  });

  it("refuses large and broken files", async () => {
    await expect(
      readImportFile(file(new Uint8Array(MAX_IMPORT_BYTES + 1))),
    ).rejects.toThrow(ImportFileError);
    await expect(
      readImportFile(file(Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x00]))),
    ).rejects.toMatchObject({ code: "unreadable" });
  });
});
