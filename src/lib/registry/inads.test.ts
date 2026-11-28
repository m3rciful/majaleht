import { describe, expect, it } from "vitest";
import { shortAddress, shortAddressFromFull } from "./address";
import { parseGazetteer } from "./inads";
import exact from "./fixtures/inads-ahtme-mnt-35.json";
import mixed from "./fixtures/inads-ahtme-mnt-3.json";

describe("shortAddress", () => {
  it("leaves out city districts, keeps villages", () => {
    expect(
      shortAddress({
        street: "Ahtme mnt 35",
        settlement: "Ahtme linnaosa",
        municipality: "Kohtla-Järve linn",
      }),
    ).toBe("Ahtme mnt 35, Kohtla-Järve linn");
    expect(
      shortAddress({
        street: "Vana-Narva mnt 5",
        settlement: "Kiiu alevik",
        municipality: "Kuusalu vald",
      }),
    ).toBe("Vana-Narva mnt 5, Kiiu alevik, Kuusalu vald");
    expect(shortAddress({ street: "Narva mnt 5" })).toBe("Narva mnt 5");
  });

  it("reads a full address in registry order", () => {
    expect(
      shortAddressFromFull(
        "Ida-Viru maakond, Kohtla-Järve linn, Ahtme linnaosa, Ahtme mnt 35",
      ),
    ).toBe("Ahtme mnt 35, Kohtla-Järve linn");
    expect(shortAddressFromFull("Harju maakond, Tallinn, Narva mnt 5")).toBe(
      "Narva mnt 5, Tallinn",
    );
    expect(shortAddressFromFull("Narva mnt 5")).toBe("Narva mnt 5");
  });
});

describe("parseGazetteer", () => {
  it("returns buildings with their EHR code and ADS id", () => {
    const candidates = parseGazetteer(exact);
    expect(candidates.map((c) => c.street)).toEqual([
      "Ahtme mnt 35",
      "Ahtme mnt 35a",
      "Ahtme mnt 35b",
    ]);
    expect(candidates[0]).toEqual({
      ehrCode: "102011470",
      adsOid: "EE00668043",
      address: "Ahtme mnt 35, Kohtla-Järve linn",
      street: "Ahtme mnt 35",
      fullAddress:
        "Ida-Viru maakond, Kohtla-Järve linn, Ahtme linnaosa, Ahtme mnt 35",
      municipality: "Kohtla-Järve linn",
      postalCode: "31023",
    });
  });

  it("skips parcels and other non-buildings", () => {
    expect(parseGazetteer(mixed).map((c) => c.street)).toEqual([
      "Ahtme mnt 31",
      "Ahtme mnt 32",
      "Ahtme mnt 32b",
      "Ahtme mnt 33",
    ]);
  });

  it("drops duplicates and entries without an EHR code", () => {
    const address = {
      liikVal: "EHITISHOONE",
      tunnus: "102011470",
      aadresstekst: "Ahtme mnt 35",
    };
    expect(
      parseGazetteer({
        addresses: [address, address, { ...address, tunnus: "" }],
      }),
    ).toHaveLength(1);
    expect(parseGazetteer({ addresses: null })).toEqual([]);
  });

  it("rejects a response that is not a gazetteer answer", () => {
    expect(() => parseGazetteer({ addresses: "nope" })).toThrow();
  });
});
