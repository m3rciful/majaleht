// Ehitisregister building data (GET /api/building/v3/buildingData, docs/roadmap.md
// Р4): the building and its apartments, mapped to our fields. Pure: the
// response is fetched in src/server/registry/ehr.ts.
import { z } from "zod";
import type { HeatingType } from "@/db/schema/enums";
import { shortAddressFromFull } from "./address";

export const ENERGY_CLASSES = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
type EnergyClass = (typeof ENERGY_CLASSES)[number];
const isEnergyClass = (v: string | undefined): v is EnergyClass =>
  (ENERGY_CLASSES as readonly (string | undefined)[]).includes(v);

export type EhrApartment = {
  /** Text: numbers like "12a" exist. */
  number: string;
  /** Entrance floor ("sissepaasuKorrus"). */
  floor: number;
  rooms: number | null;
  areaM2: number | null;
};

export type EhrBuilding = {
  ehrCode: string;
  adsOid: string | null;
  /** Short form for `buildings.address`. */
  address: string;
  fullAddress: string;
  /** Registry name, e.g. "Elamu 65krt". */
  name: string | null;
  builtYear: number | null;
  floors: number | null;
  hasElevator: boolean | null;
  heatingType: HeatingType | null;
  energyLabel: { energyClass: EnergyClass; issuedOn: string | null } | null;
  /** Residential area of the building ("eluruumide pind"). */
  residentialAreaM2: number | null;
  /** Sorted by number. */
  apartments: EhrApartment[];
};

/** Numbers come as strings ("48.4"), sometimes empty. */
const num = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  });
const text = z.string().nullish();
/** A list the registry may also send as a single object or leave out. */
const list = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) => (v == null ? [] : Array.isArray(v) ? v : [v]),
    z.array(item),
  );

const tehnosysteemSchema = z.object({
  energiaTehnosysteemiLiik: text,
  energiaallikaLiikNimetus: text,
});

const partSchema = z.object({
  /** "K": eluruum (apartment); "Y": common area; others: non-residential. */
  liik: text,
  tahis: text,
  ehitiseOsaPohiandmed: z
    .object({
      pind: num,
      tubadeArv: num,
      sissepaasuKorrus: num,
    })
    .nullish(),
  ehitiseOsaTehnosysteemid: z
    .object({ energiaTehnosysteem: list(tehnosysteemSchema) })
    .nullish(),
});

const responseSchema = z.object({
  ehitis: z.object({
    ehitiseAndmed: z.object({
      ehrKood: z.string(),
      adsOid: text,
      nimetus: text,
      taisaadress: text,
      esmaneKasutus: num,
    }),
    ehitisePohiandmed: z.object({ maxKorrusteArv: num, lift: num }).nullish(),
    ehitiseKehand: z
      .object({
        kehand: list(
          z.object({
            ehitiseOsad: z.object({ ehitiseOsa: list(partSchema) }).nullish(),
          }),
        ),
      })
      .nullish(),
    ehitiseKasutusotstarbed: z
      .object({
        kasutusotstarve: list(z.object({ eluruumidePind: num })),
      })
      .nullish(),
    ehitiseEnergiamargised: z
      .object({
        energiamargis: list(
          z.object({ energiaKlass: text, energiaMargiseKp: text }),
        ),
      })
      .nullish(),
    ehitiseTehnilisedNaitajad: z
      .object({
        tehnilineNaitaja: list(z.object({ klKood: text, nimetus: text })),
      })
      .nullish(),
  }),
});

type Part = z.infer<typeof partSchema>;
type Response = z.infer<typeof responseSchema>["ehitis"];

/** Throws a ZodError if the response is not building data. */
export function parseEhrBuilding(json: unknown): EhrBuilding {
  const e = responseSchema.parse(json).ehitis;
  const data = e.ehitiseAndmed;
  const parts = (e.ehitiseKehand?.kehand ?? []).flatMap(
    (k) => k.ehitiseOsad?.ehitiseOsa ?? [],
  );
  const apartmentParts = parts.filter((p) => p.liik === "K");
  const fullAddress = data.taisaadress ?? "";
  const lifts = e.ehitisePohiandmed?.lift;

  return {
    ehrCode: data.ehrKood,
    adsOid: data.adsOid ?? null,
    address: shortAddressFromFull(fullAddress),
    fullAddress,
    name: data.nimetus ?? null,
    builtYear: data.esmaneKasutus,
    floors: e.ehitisePohiandmed?.maxKorrusteArv ?? null,
    hasElevator: lifts == null ? null : lifts > 0,
    heatingType: heatingType(apartmentParts, e),
    energyLabel: latestEnergyLabel(e),
    residentialAreaM2:
      e.ehitiseKasutusotstarbed?.kasutusotstarve.find(
        (k) => k.eluruumidePind !== null,
      )?.eluruumidePind ?? null,
    apartments: apartmentParts
      .flatMap((p): EhrApartment[] => {
        const number = p.tahis?.trim();
        const basics = p.ehitiseOsaPohiandmed;
        if (!number || basics?.sissepaasuKorrus == null) return [];
        return [
          {
            number,
            floor: basics.sissepaasuKorrus,
            rooms: basics.tubadeArv,
            areaM2: basics.pind,
          },
        ];
      })
      .sort((a, b) => compareApartmentNumbers(a.number, b.number)),
  };
}

/** "2" < "10" < "10a" < "11". */
export function compareApartmentNumbers(a: string, b: string): number {
  return (
    (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b, "et")
  );
}

const isDistrictHeating = (name: string | null | undefined) =>
  !!name?.toLowerCase().includes("kaugküte");

/**
 * District heating if most apartments have it. The `oper` flag is a change
 * marker, not validity, so it is ignored (docs/roadmap.md Р4). Without data per
 * apartment the building's own technical data decide: district heating first.
 */
function heatingType(apartments: Part[], e: Response): HeatingType | null {
  const sources = apartments.map((p) =>
    (p.ehitiseOsaTehnosysteemid?.energiaTehnosysteem ?? [])
      .filter((t) => t.energiaTehnosysteemiLiik === "TEHNO_SOOJUSA")
      .map((t) => t.energiaallikaLiikNimetus),
  );
  const known = sources.filter((s) => s.length > 0);
  if (known.length > 0) {
    const district = known.filter((s) => s.some(isDistrictHeating)).length;
    return district * 2 > known.length ? "central" : "local";
  }

  const building = (e.ehitiseTehnilisedNaitajad?.tehnilineNaitaja ?? [])
    .filter(
      (t) => t.klKood === "TEHNO_SOOJUSA" || t.klKood === "TEHNO_SOOJAVLIIK",
    )
    .map((t) => t.nimetus);
  if (building.length === 0) return null;
  return building.some(isDistrictHeating) ? "central" : "local";
}

/** The newest label; "ENERGIAKL_E" → "E". */
function latestEnergyLabel(e: Response): EhrBuilding["energyLabel"] {
  const labels = (e.ehitiseEnergiamargised?.energiamargis ?? [])
    .flatMap((m) => {
      const energyClass = /^ENERGIAKL_(.)$/.exec(m.energiaKlass ?? "")?.[1];
      if (!isEnergyClass(energyClass)) return [];
      return [
        { energyClass, issuedOn: m.energiaMargiseKp?.slice(0, 10) ?? null },
      ];
    })
    .sort((a, b) => (b.issuedOn ?? "").localeCompare(a.issuedOn ?? ""));
  return labels[0] ?? null;
}
