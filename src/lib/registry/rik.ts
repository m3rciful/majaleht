// Äriregister XML API (ariregxmlv6.rik.ee, docs/roadmap.md Р4): finds the
// apartment association (KÜ) of a building by name. `lihtandmedTasuta_v1` is
// free and needs no account; `lihtandmed_v3` (with an account) also returns
// the status and the KÜ's property addresses, which identify the building.
// Pure: requests are sent in src/server/registry/rik.ts.
import { XMLParser } from "fast-xml-parser";

export type RikOperation = "lihtandmedTasuta_v1" | "lihtandmed_v3";

export type RikCredentials = { user: string; password: string };

export type RikCompany = {
  name: string;
  regCode: string;
  formerNames: string[];
  /** "R" registered, "L" in liquidation, "N" bankrupt, "K" deleted; null in the free search. */
  status: string | null;
  /** ADS ids of the KÜ's properties (only with an account). */
  propertyAdsOids: string[];
  /** Full addresses of those properties (only with an account). */
  propertyAddresses: string[];
};

/** A name search, or (with an account) one company by its registry code. */
export type RikQuery = string | { regCode: string };

const PRODUCER_NS = "http://arireg.x-road.eu/producer/";
const SOAP_NS = "http://schemas.xmlsoap.org/soap/envelope/";

const escapeXml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/** SOAP request for a search; the account goes in the body (per the XSD). */
export function buildRikSearchRequest(
  operation: RikOperation,
  query: RikQuery,
  credentials?: RikCredentials,
  limit = 20,
): string {
  const fields: [string, string][] = [
    ...(credentials
      ? ([
          ["ariregister_kasutajanimi", credentials.user],
          ["ariregister_parool", credentials.password],
        ] as [string, string][])
      : []),
    typeof query === "string"
      ? ["evnimi", query]
      : ["ariregistri_kood", query.regCode],
    ["evarv", String(limit)],
    ["keel", "est"],
  ];
  const body = fields
    .map(([k, v]) => `<prod:${k}>${escapeXml(v)}</prod:${k}>`)
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<soapenv:Envelope xmlns:soapenv="${SOAP_NS}" xmlns:prod="${PRODUCER_NS}">` +
    `<soapenv:Header/><soapenv:Body><prod:${operation}><prod:keha>${body}</prod:keha>` +
    `</prod:${operation}></soapenv:Body></soapenv:Envelope>`
  );
}

export class RikError extends Error {
  override name = "RikError";
}

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: true,
  // Registry codes and names stay strings
  parseTagValue: false,
  isArray: (name) => name === "item",
});

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const child = (v: unknown, key: string): unknown =>
  isNode(v) ? v[key] : undefined;
const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : null;
const items = (v: unknown): unknown[] => {
  const list = child(v, "item");
  return Array.isArray(list) ? list : [];
};

/** Companies from a search response; throws RikError on a SOAP fault. */
export function parseRikSearchResponse(
  xml: string,
  operation: RikOperation,
): RikCompany[] {
  let doc: unknown;
  try {
    doc = parser.parse(xml);
  } catch {
    throw new RikError("Response is not XML");
  }
  const body = child(child(doc, "Envelope"), "Body");
  const fault = child(body, "Fault");
  if (fault !== undefined) {
    throw new RikError(str(child(fault, "faultstring")) ?? "SOAP fault");
  }
  const response = child(body, `${operation}Response`);
  if (response === undefined) throw new RikError("Unexpected response");

  return items(child(child(response, "keha"), "ettevotjad")).flatMap(
    (item): RikCompany[] => {
      const name = str(child(item, "evnimi"));
      const regCode = str(child(item, "ariregistri_kood"));
      if (!name || !regCode) return [];
      const former = child(child(item, "kehtetud_nimed"), "evnimi");
      return [
        {
          name,
          regCode,
          formerNames: (Array.isArray(former) ? former : [former])
            .map((n) => str(child(n, "evnimi")))
            .filter((n): n is string => n !== null),
          status: str(child(item, "staatus")),
          propertyAdsOids: items(child(item, "ky_kinnistu_aadressid"))
            .map((a) => str(child(a, "ads_oid")))
            .filter((oid): oid is string => oid !== null),
          propertyAddresses: items(child(item, "ky_kinnistu_aadressid"))
            .map((a) => str(child(a, "ads_normaliseeritud_taisaadress")))
            .filter((a): a is string => a !== null),
        },
      ];
    },
  );
}

/** Estonian registry code: 8 digits, the last a check digit (modulo 11). */
export function isValidRegCode(code: string): boolean {
  if (!/^\d{8}$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = (weights: number[]) =>
    weights.reduce((sum, w, i) => sum + w * (digits[i] ?? 0), 0) % 11;
  let c = check([1, 2, 3, 4, 5, 6, 7]);
  if (c === 10) c = check([3, 4, 5, 6, 7, 8, 9]);
  if (c === 10) c = 0;
  return c === digits[7];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const STREET_TYPES =
  /\s+(tn|tänav|mnt|maantee|pst|puiestee|tee|põik|plats|väljak)(?=\s+\S+$)/iu;

/** "Kase tn 5" → "Kase 5": some KÜ names leave out the street type. */
export function streetWithoutType(street: string): string {
  return street.replace(STREET_TYPES, "");
}

/** "Kohtla-Järve linn" → "Kohtla-Järve", "Kuusalu vald" → "Kuusalu". */
const placeName = (municipality: string) =>
  municipality.replace(/\s+(linn|vald)$/iu, "").trim();

type BuildingRef = {
  /** Street and number, e.g. "Ahtme mnt 35". */
  street: string;
  municipality: string | null;
  adsOid: string | null;
};

/**
 * KÜs among search results that may be the building's. `match` is certain:
 * the KÜ owns the building's property (only with an account). Otherwise
 * `candidates` are KÜs whose name contains the street and number ("Ahtme mnt
 * 35" or "Ahtme 35", not "35a"); those naming the municipality come first, and
 * `suggested` is set when exactly one of them does. The admin confirms.
 */
export function matchAssociation(
  companies: RikCompany[],
  building: BuildingRef,
): {
  match: RikCompany | null;
  suggested: RikCompany | null;
  candidates: RikCompany[];
} {
  const active = companies.filter((c) => c.status !== "K");
  const match =
    (building.adsOid &&
      active.find((c) => c.propertyAdsOids.includes(building.adsOid ?? ""))) ||
    null;

  const streets = [building.street, streetWithoutType(building.street)].map(
    (s) =>
      new RegExp(
        `(^|[^\\p{L}\\d])${escapeRegExp(s).replace(/\s+/g, "\\s+")}(?![\\p{L}\\d])`,
        "iu",
      ),
  );
  const isKu = /korteriühistu|(^|\s)kü(\s|$)/iu;
  // A whole name: "Narva" is not in "Narva-Jõesuu linn"
  const place = building.municipality
    ? new RegExp(
        `(^|[^\\p{L}\\d-])${escapeRegExp(placeName(building.municipality))}(?![\\p{L}\\d-])`,
        "iu",
      )
    : null;
  const inPlace = (c: RikCompany) => !!place && place.test(c.name);

  const candidates = active
    .filter(
      (c) =>
        c === match ||
        (isKu.test(c.name) && streets.some((r) => r.test(c.name))),
    )
    .sort((a, b) => Number(inPlace(b)) - Number(inPlace(a)));
  const local = candidates.filter(inPlace);

  return {
    match,
    suggested: match ?? (local.length === 1 ? (local[0] ?? null) : null),
    candidates,
  };
}
