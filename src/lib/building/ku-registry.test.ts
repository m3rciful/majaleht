import { describe, expect, it } from "vitest";
import type { RikCompany } from "@/lib/registry/rik";
import { compareKu, kuQuery } from "./ku-registry";

const company = (overrides: Partial<RikCompany>): RikCompany => ({
  name: "Tallinn, Narva mnt 5 korteriühistu",
  regCode: "80000006",
  formerNames: [],
  status: "R",
  propertyAdsOids: [],
  propertyAddresses: ["Harju maakond, Tallinn, Narva mnt 5"],
  ...overrides,
});

describe("kuQuery", () => {
  it("asks by registry code when one is stored, else by name", () => {
    expect(kuQuery({ kuName: "X KÜ", kuRegCode: "80000006" })).toEqual({
      regCode: "80000006",
    });
    expect(kuQuery({ kuName: "X KÜ", kuRegCode: null })).toBe("X KÜ");
  });
});

describe("compareKu", () => {
  it("finds the KÜ by its registry code and tells what changed", () => {
    const result = compareKu(
      { kuName: "Narva mnt 5 KÜ", kuRegCode: "80000006" },
      [company({ regCode: "80000011" }), company({})],
    );
    expect(result).toEqual({
      status: "found",
      company: {
        name: "Tallinn, Narva mnt 5 korteriühistu",
        regCode: "80000006",
        status: "R",
        propertyAddresses: ["Harju maakond, Tallinn, Narva mnt 5"],
      },
      changed: { name: true, regCode: false },
    });
  });

  it("reports nothing found for an unknown registry code", () => {
    expect(
      compareKu({ kuName: "X", kuRegCode: "80000000" }, [company({})]),
    ).toEqual({ status: "notFound" });
  });

  it("without a code, takes the one company with the same (or former) name", () => {
    const result = compareKu(
      { kuName: "tallinn,  narva MNT 5 korteriühistu", kuRegCode: null },
      [company({}), company({ name: "Other KÜ", regCode: "80000011" })],
    );
    expect(result).toMatchObject({
      status: "found",
      changed: { name: true, regCode: true },
    });
    expect(
      compareKu({ kuName: "Old name", kuRegCode: null }, [
        company({ formerNames: ["Old name"] }),
      ]),
    ).toMatchObject({ status: "found", company: { regCode: "80000006" } });
  });

  it("without a code and no exact name, offers the active companies", () => {
    const result = compareKu({ kuName: "Narva 5", kuRegCode: null }, [
      company({}),
      company({ regCode: "80000027", status: "K" }),
    ]);
    expect(result).toMatchObject({
      status: "choose",
      candidates: [{ regCode: "80000006" }],
    });
    expect(compareKu({ kuName: "Narva 5", kuRegCode: null }, [])).toEqual({
      status: "notFound",
    });
  });
});
