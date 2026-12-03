import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildRikSearchRequest,
  isValidRegCode,
  matchAssociation,
  parseRikSearchResponse,
  RikError,
  streetWithoutType,
} from "./rik";

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");

describe("buildRikSearchRequest", () => {
  it("escapes the name and puts the account in the body", () => {
    const xml = buildRikSearchRequest("lihtandmed_v3", "A & <B>", {
      user: "u",
      password: "p<w>",
    });
    expect(xml).toContain("<prod:lihtandmed_v3><prod:keha>");
    expect(xml).toContain("<prod:evnimi>A &amp; &lt;B&gt;</prod:evnimi>");
    expect(xml).toContain(
      "<prod:ariregister_kasutajanimi>u</prod:ariregister_kasutajanimi>",
    );
    expect(xml).toContain(
      "<prod:ariregister_parool>p&lt;w&gt;</prod:ariregister_parool>",
    );
  });

  it("asks for one company by its registry code", () => {
    const xml = buildRikSearchRequest("lihtandmed_v3", {
      regCode: "80000006",
    });
    expect(xml).toContain(
      "<prod:ariregistri_kood>80000006</prod:ariregistri_kood>",
    );
    expect(xml).not.toContain("evnimi");
  });

  it("sends no account for the free search", () => {
    expect(
      buildRikSearchRequest("lihtandmedTasuta_v1", "Ahtme mnt 35"),
    ).not.toContain("ariregister_kasutajanimi");
  });
});

describe("parseRikSearchResponse", () => {
  it("reads the free search (real response)", () => {
    expect(
      parseRikSearchResponse(
        fixture("rik-free-ahtme-mnt-35.xml"),
        "lihtandmedTasuta_v1",
      ),
    ).toEqual([
      {
        name: "Kohtla-Järve linn, Ahtme mnt 35 korteriühistu",
        regCode: "80015524",
        formerNames: [
          "AHTME MNT 35 KORTERIÜHISTU",
          "Kohtla-Järve linn, Ahtme linnaosa, Ahtme mnt 35 korteriühistu",
        ],
        status: null,
        propertyAdsOids: [],
        propertyAddresses: [],
      },
    ]);
  });

  it("reads status and property addresses (sample written from the XSD)", () => {
    const companies = parseRikSearchResponse(
      fixture("rik-v3-sample.xml"),
      "lihtandmed_v3",
    );
    expect(
      companies.map((c) => [c.regCode, c.status, c.propertyAdsOids]),
    ).toEqual([
      ["80000006", "R", ["ME00000001", "ME00000002"]],
      ["80000011", "R", ["ME00000003"]],
      ["80000027", "K", ["ME00000001"]],
    ]);
    expect(companies[0]?.propertyAddresses).toEqual([
      "Harju maakond, Tallinn, Kesklinna linnaosa, Narva mnt 5",
      "Harju maakond, Tallinn, Kesklinna linnaosa, Hobujaama tn 10",
    ]);
  });

  it("throws on a SOAP fault and on garbage", () => {
    expect(() =>
      parseRikSearchResponse(
        fixture("rik-fault-bad-account.xml"),
        "lihtandmed_v3",
      ),
    ).toThrow(new RikError("Incorrect user name or password."));
    expect(() =>
      parseRikSearchResponse("<html>busy</html>", "lihtandmed_v3"),
    ).toThrow(RikError);
  });
});

describe("isValidRegCode", () => {
  it("checks the check digit", () => {
    expect(isValidRegCode("80015524")).toBe(true);
    expect(isValidRegCode("80015525")).toBe(false);
    expect(isValidRegCode("12594163")).toBe(true);
    expect(isValidRegCode("8001552")).toBe(false);
    expect(isValidRegCode("8001552a")).toBe(false);
  });
});

describe("streetWithoutType", () => {
  it("drops the street type before the number", () => {
    expect(streetWithoutType("Kase tn 5")).toBe("Kase 5");
    expect(streetWithoutType("Ahtme mnt 35")).toBe("Ahtme 35");
    expect(streetWithoutType("Mere pst 6b")).toBe("Mere 6b");
    expect(streetWithoutType("Tee 5")).toBe("Tee 5");
  });
});

describe("matchAssociation", () => {
  const narva = parseRikSearchResponse(
    fixture("rik-free-narva-mnt-5.xml"),
    "lihtandmedTasuta_v1",
  );

  it("keeps KÜs with exactly this street and number, local ones first", () => {
    const result = matchAssociation(narva, {
      street: "Narva mnt 5",
      municipality: "Tallinn",
      adsOid: null,
    });
    expect(result.candidates.map((c) => c.name)).toEqual([
      "Tallinn, Hobujaama tn 10, Narva mnt 5 korteriühistu",
      "Jõhvi vald, Jõhvi linn, Narva mnt 5 korteriühistu",
      "Narva-Jõesuu linn, Olgina alevik, Narva mnt 5 korteriühistu",
    ]);
    expect(result.match).toBeNull();
    expect(result.suggested?.regCode).toBe("80246258");
  });

  it("does not take Narva-Jõesuu for Narva", () => {
    const result = matchAssociation(narva, {
      street: "Narva mnt 5",
      municipality: "Narva linn",
      adsOid: null,
    });
    expect(result.suggested).toBeNull();
    expect(result.candidates).toHaveLength(3);
  });

  it("matches the street without its type", () => {
    const kase = [
      {
        name: "Kose vald, Kose-Uuemõisa alevik, Kase 5 korteriühistu",
        regCode: "1",
        formerNames: [],
        status: null,
        propertyAdsOids: [],
        propertyAddresses: [],
      },
    ];
    expect(
      matchAssociation(kase, {
        street: "Kase tn 5",
        municipality: "Kose vald",
        adsOid: null,
      }).suggested?.regCode,
    ).toBe("1");
  });

  it("is certain with an account: the KÜ owns the building", () => {
    const companies = parseRikSearchResponse(
      fixture("rik-v3-sample.xml"),
      "lihtandmed_v3",
    );
    const result = matchAssociation(companies, {
      street: "Narva mnt 5",
      municipality: "Tallinn",
      adsOid: "ME00000001",
    });
    // The deleted KÜ with the same property is skipped
    expect(result.match?.regCode).toBe("80000006");
    expect(result.suggested).toBe(result.match);
    expect(result.candidates.map((c) => c.regCode)).toEqual([
      "80000006",
      "80000011",
    ]);
  });
});
