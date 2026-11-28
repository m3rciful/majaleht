import { describe, expect, it } from "vitest";
import { apartmentsToCsv, parseCsv, parseImportTable } from "./import";

describe("parseCsv", () => {
  it("finds the delimiter and handles quotes and a BOM", () => {
    expect(parseCsv('﻿nr;pind\r\n1;"54,3"\r\n2;48\r\n')).toEqual([
      ["nr", "pind"],
      ["1", "54,3"],
      ["2", "48"],
    ]);
    expect(parseCsv('number,area\n12a,"54,3"\n"say ""hi""",1')).toEqual([
      ["number", "area"],
      ["12a", "54,3"],
      ['say "hi"', "1"],
    ]);
    expect(parseCsv("number\tarea\n1\t2")).toEqual([
      ["number", "area"],
      ["1", "2"],
    ]);
  });
});

describe("parseImportTable", () => {
  it("reads the header in any of the languages, below a title", () => {
    const result = parseImportTable([
      ["Näidise tn 1", "", ""],
      ["Korteri nr.", "Pindala, m²", "Kaasomandi osa", "Märkus"],
      ["1", "54,3", "543/40000", "x"],
      ["", "", "", ""],
      ["2", "", " 600 / 40000 ", ""],
    ]);
    expect(result.errors).toEqual([]);
    expect(result.fields).toEqual(["areaM2", "share"]);
    expect(result.rows).toEqual([
      {
        line: 3,
        number: "1",
        values: { areaM2: 54.3, shareNumerator: 543, shareDenominator: 40000 },
      },
      // An empty cell leaves the value as it is
      {
        line: 5,
        number: "2",
        values: { shareNumerator: 600, shareDenominator: 40000 },
      },
    ]);

    expect(
      parseImportTable([
        ["Квартира", "Комнат", "Числитель", "Знаменатель"],
        ["12", "3", "543", "40000"],
      ]).rows,
    ).toEqual([
      {
        line: 2,
        number: "12",
        values: { rooms: 3, shareNumerator: 543, shareDenominator: 40000 },
      },
    ]);
  });

  it("reports errors by line and column", () => {
    const { rows, errors } = parseImportTable([
      ["number", "rooms", "area_m2", "share_numerator", "share_denominator"],
      ["1", "0", "54.333", "", ""],
      ["2", "2", "50", "543", ""],
      ["3", "", "", "50000", "40000"],
      ["", "2", "", "", ""],
      ["4", "2", "", "", ""],
      ["4", "3", "", "", ""],
    ]);
    expect(rows.map((r) => r.number)).toEqual(["4"]);
    expect(errors).toEqual([
      { line: 2, field: "rooms", code: "invalid" },
      { line: 2, field: "areaM2", code: "invalid" },
      { line: 3, field: "shareNumerator", code: "shareIncomplete" },
      { line: 4, field: "shareNumerator", code: "invalid" },
      { line: 5, code: "missingNumber" },
      { line: 7, code: "duplicate" },
    ]);
  });

  it("needs a header with a number and a value column, and rows", () => {
    expect(parseImportTable([["a", "b"]]).errors).toEqual([
      { code: "noHeader" },
    ]);
    expect(parseImportTable([["number", "note"]]).errors).toEqual([
      { code: "noColumns" },
    ]);
    expect(parseImportTable([["number", "area"]]).errors).toEqual([
      { code: "noRows" },
    ]);
    expect(
      parseImportTable([
        ["number", "share"],
        ["1", "0.0135"],
      ]).errors,
    ).toEqual([{ line: 2, field: "share", code: "invalid" }]);
  });
});

describe("apartmentsToCsv", () => {
  const rows = [
    {
      number: "1",
      rooms: 2,
      areaM2: 54.3,
      shareNumerator: 543,
      shareDenominator: 40000,
    },
    {
      number: "2",
      rooms: null,
      areaM2: null,
      shareNumerator: null,
      shareDenominator: null,
    },
  ];

  it("writes a file the import reads back", () => {
    for (const comma of [true, false]) {
      const csv = apartmentsToCsv(rows, comma);
      expect(csv.startsWith("﻿")).toBe(true);
      const parsed = parseImportTable(parseCsv(csv));
      expect(parsed.errors).toEqual([]);
      expect(parsed.rows).toEqual([
        {
          line: 2,
          number: "1",
          values: {
            rooms: 2,
            areaM2: 54.3,
            shareNumerator: 543,
            shareDenominator: 40000,
          },
        },
        { line: 3, number: "2", values: {} },
      ]);
    }
    expect(apartmentsToCsv(rows, true)).toContain("1;2;54,3;543;40000");
    expect(apartmentsToCsv(rows, false)).toContain("1,2,54.3,543,40000");
  });
});
