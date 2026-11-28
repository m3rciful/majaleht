// In-ADS address search (Maa- ja Ruumiamet gazetteer, docs/roadmap.md Р4):
// the user types an address, we offer the buildings it matches.
import { z } from "zod";
import { shortAddress } from "./address";

/** In-ADS terms: search only from 4 characters, 500 ms after the last key. */
export const MIN_ADDRESS_QUERY_LENGTH = 4;

export type BuildingCandidate = {
  ehrCode: string;
  /** ADS object id of the building, e.g. "EE00668043". */
  adsOid: string | null;
  /** Short form for `buildings.address`: "Ahtme mnt 35, Kohtla-Järve linn". */
  address: string;
  /** Street and number only, e.g. "Ahtme mnt 35" (KÜ names contain it). */
  street: string;
  fullAddress: string;
  /** e.g. "Kohtla-Järve linn"; KÜ names usually start with it. */
  municipality: string | null;
  postalCode: string | null;
};

const text = z.string().nullish();

const gazetteerSchema = z.object({
  addresses: z
    .array(
      z.object({
        liikVal: text,
        tunnus: text,
        ads_oid: text,
        aadresstekst: text,
        taisaadress: text,
        asustusyksus: text,
        omavalitsus: text,
        sihtnumber: text,
      }),
    )
    .nullish(),
});

/** Buildings from a gazetteer response; other objects (parcels, streets) are skipped. */
export function parseGazetteer(json: unknown): BuildingCandidate[] {
  const { addresses } = gazetteerSchema.parse(json);
  const seen = new Set<string>();
  const result: BuildingCandidate[] = [];
  for (const a of addresses ?? []) {
    const ehrCode = a.tunnus?.trim();
    const street = a.aadresstekst?.trim();
    if (a.liikVal !== "EHITISHOONE" || !ehrCode || !street) continue;
    if (!/^\d+$/.test(ehrCode) || seen.has(ehrCode)) continue;
    seen.add(ehrCode);
    result.push({
      ehrCode,
      adsOid: a.ads_oid || null,
      address: shortAddress({
        street,
        settlement: a.asustusyksus,
        municipality: a.omavalitsus,
      }),
      street,
      fullAddress: a.taisaadress ?? street,
      municipality: a.omavalitsus || null,
      postalCode: a.sihtnumber || null,
    });
  }
  return result;
}
