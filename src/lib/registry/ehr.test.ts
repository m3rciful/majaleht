import { describe, expect, it } from "vitest";
import { compareApartmentNumbers, parseEhrBuilding } from "./ehr";
import fixture from "./fixtures/ehr-102011470.json";

/** The fixture with one apartment's (or every apartment's) data replaced. */
const withParts = (
  map: (part: Record<string, unknown>) => Record<string, unknown>,
) => {
  const copy = structuredClone(fixture) as {
    ehitis: {
      ehitiseKehand: {
        kehand: { ehitiseOsad: { ehitiseOsa: Record<string, unknown>[] } }[];
      };
    };
  };
  for (const k of copy.ehitis.ehitiseKehand.kehand) {
    k.ehitiseOsad.ehitiseOsa = k.ehitiseOsad.ehitiseOsa.map(map);
  }
  return copy;
};

describe("parseEhrBuilding", () => {
  const building = parseEhrBuilding(fixture);

  it("maps the building data", () => {
    expect(building).toMatchObject({
      ehrCode: "102011470",
      adsOid: "EE00668043",
      address: "Ahtme mnt 35, Kohtla-Järve linn",
      name: "Elamu 65krt",
      builtYear: 1986,
      floors: 5,
      hasElevator: false,
      heatingType: "central",
      energyLabel: { energyClass: "E", issuedOn: "2009-02-20" },
      residentialAreaM2: 3515.4,
    });
  });

  it("lists the 65 apartments in number order, without the common area", () => {
    expect(building.apartments).toHaveLength(65);
    expect(building.apartments[0]).toEqual({
      number: "1",
      floor: 1,
      rooms: 2,
      areaM2: 48.4,
    });
    expect(building.apartments.map((a) => a.number).slice(13, 16)).toEqual([
      "14",
      "15",
      "16",
    ]);
    const total = building.apartments.reduce((s, a) => s + (a.areaM2 ?? 0), 0);
    expect(total).toBeCloseTo(3515.4, 1);
  });

  it("decides heating by most apartments, ignoring the `oper` flag", () => {
    // 62 apartments: district heating; 3 more also have electric heating
    expect(building.heatingType).toBe("central");
    const electric = withParts((p) => ({
      ...p,
      ehitiseOsaTehnosysteemid: {
        energiaTehnosysteem: [
          {
            energiaTehnosysteemiLiik: "TEHNO_SOOJUSA",
            energiaallikaLiikNimetus: "elektriotseküte",
          },
        ],
      },
    }));
    expect(parseEhrBuilding(electric).heatingType).toBe("local");
  });

  it("falls back to the building's technical data without data per apartment", () => {
    const none = withParts((p) => ({ ...p, ehitiseOsaTehnosysteemid: null }));
    // The building lists kohtküte and kaugküte: district heating wins
    expect(parseEhrBuilding(none).heatingType).toBe("central");
  });

  it("skips apartments without an entrance floor and tolerates single objects", () => {
    const parsed = parseEhrBuilding(
      withParts((p) =>
        p.tahis === "1" ? { ...p, ehitiseOsaPohiandmed: { pind: "" } } : p,
      ),
    );
    expect(parsed.apartments).toHaveLength(64);

    const single = structuredClone(fixture) as unknown as {
      ehitis: Record<string, unknown>;
    };
    single.ehitis.ehitiseEnergiamargised = {
      energiamargis: {
        energiaKlass: "ENERGIAKL_C",
        energiaMargiseKp: "2020-05-01T00:00:00.000",
      },
    };
    expect(parseEhrBuilding(single).energyLabel).toEqual({
      energyClass: "C",
      issuedOn: "2020-05-01",
    });
  });

  it("rejects a response without building data", () => {
    expect(() => parseEhrBuilding({ message: "Unknown Building!" })).toThrow();
  });
});

describe("compareApartmentNumbers", () => {
  it("sorts numerically, then by letter", () => {
    expect(["10", "2", "10a", "1", "11"].sort(compareApartmentNumbers)).toEqual(
      ["1", "2", "10", "10a", "11"],
    );
  });
});
