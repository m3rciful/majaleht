import { describe, expect, it } from "vitest";
import { apartmentEditSchema, parseDecimal } from "./apartment";

const valid = {
  rooms: "2",
  areaM2: "54,30",
  shareNumerator: "543",
  shareDenominator: "40000",
  status: "active",
};

const errorPaths = (input: unknown) => {
  const r = apartmentEditSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("parseDecimal", () => {
  it("accepts a comma or a point, empty is null", () => {
    expect(parseDecimal("54,3")).toBe(54.3);
    expect(parseDecimal(" 1 054.25 ")).toBe(1054.25);
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("-1")).toBeNaN();
    expect(parseDecimal("abc")).toBeNaN();
  });
});

describe("apartmentEditSchema", () => {
  it("turns the typed strings into column values", () => {
    expect(apartmentEditSchema.parse(valid)).toEqual({
      rooms: 2,
      areaM2: 54.3,
      shareNumerator: 543,
      shareDenominator: 40000,
      status: "active",
    });
    expect(
      apartmentEditSchema.parse({
        rooms: "",
        areaM2: "",
        shareNumerator: "",
        shareDenominator: "",
        status: "vacant",
      }),
    ).toEqual({
      rooms: null,
      areaM2: null,
      shareNumerator: null,
      shareDenominator: null,
      status: "vacant",
    });
  });

  it("rejects impossible values", () => {
    expect(errorPaths({ ...valid, rooms: "0" })).toEqual(["rooms"]);
    expect(errorPaths({ ...valid, rooms: "1.5" })).toEqual(["rooms"]);
    expect(errorPaths({ ...valid, areaM2: "0" })).toEqual(["areaM2"]);
    expect(errorPaths({ ...valid, areaM2: "54.333" })).toEqual(["areaM2"]);
    expect(errorPaths({ ...valid, shareDenominator: "0" })).toEqual([
      "shareDenominator",
    ]);
    expect(errorPaths({ ...valid, status: "sold" })).toEqual(["status"]);
  });

  it("a share needs both parts and is at most the whole", () => {
    expect(errorPaths({ ...valid, shareDenominator: "" })).toEqual([
      "shareDenominator",
    ]);
    expect(errorPaths({ ...valid, shareNumerator: "" })).toEqual([
      "shareNumerator",
    ]);
    expect(
      errorPaths({ ...valid, shareNumerator: "5", shareDenominator: "4" }),
    ).toEqual(["shareNumerator"]);
  });
});
