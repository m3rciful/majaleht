// Requests to the public registries (docs/roadmap.md Р4): In-ADS address search,
// Ehitisregister building data, Äriregister KÜ search. Parsing is in
// src/lib/registry/. Base URLs can be overridden by env (tests use a stub).
import {
  MIN_ADDRESS_QUERY_LENGTH,
  parseGazetteer,
  type BuildingCandidate,
} from "@/lib/registry/inads";
import { SOURCE_URL } from "@/lib/about";
import { parseEhrBuilding, type EhrBuilding } from "@/lib/registry/ehr";
import {
  buildRikSearchRequest,
  matchAssociation,
  parseRikSearchResponse,
  RikError,
  streetWithoutType,
  type RikCompany,
  type RikCredentials,
  type RikQuery,
  type RikOperation,
} from "@/lib/registry/rik";

type Registry = "inads" | "ehr" | "rik";

export class RegistryError extends Error {
  override name = "RegistryError";
  constructor(
    readonly registry: Registry,
    readonly reason: "unavailable" | "notFound" | "badResponse",
    options?: { cause?: unknown },
  ) {
    super(`${registry}: ${reason}`, options);
  }
}

type Options = {
  fetch?: typeof fetch;
  /** Other base URLs (e2e registry stub). */
  baseUrls?: Partial<Record<Registry, string>>;
};

const TIMEOUT_MS = 10_000;
const USER_AGENT = `Majaleht (+${SOURCE_URL})`;

const urls = (options: Options) => ({
  inads:
    options.baseUrls?.inads ??
    process.env.INADS_URL ??
    "https://inaadress.maaamet.ee/inaadress/gazetteer",
  ehr:
    options.baseUrls?.ehr ??
    process.env.EHR_URL ??
    "https://livekluster.ehr.ee/api/building/v3/buildingData",
  rik:
    options.baseUrls?.rik ??
    process.env.RIK_API_URL ??
    "https://ariregxmlv6.rik.ee/",
});

async function send(
  registry: Registry,
  url: string,
  init: RequestInit,
  options: Options,
): Promise<Response> {
  try {
    return await (options.fetch ?? fetch)(url, {
      ...init,
      headers: { "User-Agent": USER_AGENT, ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (cause) {
    throw new RegistryError(registry, "unavailable", { cause });
  }
}

function parsed<T>(registry: Registry, parse: () => T): T {
  try {
    return parse();
  } catch (cause) {
    throw new RegistryError(registry, "badResponse", { cause });
  }
}

/** Buildings matching a typed address; [] below 4 characters (In-ADS terms). */
export async function searchBuildings(
  query: string,
  options: Options = {},
): Promise<BuildingCandidate[]> {
  const address = query.trim();
  if (address.length < MIN_ADDRESS_QUERY_LENGTH) return [];
  const url = new URL(urls(options).inads);
  url.search = new URLSearchParams({
    address,
    results: "10",
    features: "EHITISHOONE",
  }).toString();

  const res = await send("inads", url.toString(), {}, options);
  if (!res.ok) throw new RegistryError("inads", "unavailable");
  const json: unknown = await res.json().catch(() => null);
  return parsed("inads", () => parseGazetteer(json));
}

/** Current data of a building from Ehitisregister. */
export async function fetchEhrBuilding(
  ehrCode: string,
  options: Options = {},
): Promise<EhrBuilding> {
  if (!/^\d{1,15}$/.test(ehrCode)) throw new RegistryError("ehr", "notFound");
  const url = new URL(urls(options).ehr);
  url.searchParams.set("ehr_code", ehrCode);

  const res = await send("ehr", url.toString(), {}, options);
  if (res.status === 404) throw new RegistryError("ehr", "notFound");
  if (!res.ok) throw new RegistryError("ehr", "unavailable");
  const json: unknown = await res.json().catch(() => null);
  return parsed("ehr", () => parseEhrBuilding(json));
}

function rikCredentials(): RikCredentials | undefined {
  const user = process.env.RIK_API_USER;
  const password = process.env.RIK_API_PASSWORD;
  return user && password ? { user, password } : undefined;
}

async function rikSearch(
  query: RikQuery,
  credentials: RikCredentials | undefined,
  options: Options,
): Promise<RikCompany[]> {
  const operation: RikOperation = credentials
    ? "lihtandmed_v3"
    : "lihtandmedTasuta_v1";
  const res = await send(
    "rik",
    urls(options).rik,
    {
      method: "POST",
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: `"${operation}"`,
      },
      body: buildRikSearchRequest(operation, query, credentials),
    },
    options,
  );
  // SOAP faults come with status 500 and are parsed below
  const xml = await res.text().catch(() => "");
  if (!res.ok && !xml.includes("Fault")) {
    throw new RegistryError("rik", "unavailable");
  }
  return parseRikSearchResponse(xml, operation);
}

export type RikAccountSearch =
  { ok: true; companies: RikCompany[] } | { ok: false; message: string };

/**
 * A paid search with the building's account. `ok: false` when Äriregister
 * refuses it (the message is Äriregister's); RegistryError when it does not
 * answer.
 */
export async function searchWithRikAccount(
  credentials: RikCredentials,
  query: RikQuery,
  options: Options = {},
): Promise<RikAccountSearch> {
  try {
    return {
      ok: true,
      companies: await rikSearch(query, credentials, options),
    };
  } catch (error) {
    if (!(error instanceof RikError)) throw error;
    return { ok: false, message: error.message };
  }
}

export type AssociationLookup = ReturnType<typeof matchAssociation> & {
  /** The account in RIK_API_USER / RIK_API_PASSWORD was refused; the free search was used. */
  accountFailed: boolean;
};

/**
 * The KÜ of a building, by its street and number. With an account the KÜ is
 * matched by its property address; if the account fails, the free search is
 * used instead.
 */
export async function findAssociation(
  building: Pick<BuildingCandidate, "street" | "municipality" | "adsOid">,
  options: Options = {},
): Promise<AssociationLookup> {
  let credentials = rikCredentials();
  let accountFailed = false;

  const search = async (name: string): Promise<RikCompany[]> => {
    if (credentials) {
      try {
        return await rikSearch(name, credentials, options);
      } catch (error) {
        if (!(error instanceof RikError)) throw error;
        credentials = undefined;
        accountFailed = true;
      }
    }
    try {
      return await rikSearch(name, undefined, options);
    } catch (error) {
      if (!(error instanceof RikError)) throw error;
      throw new RegistryError("rik", "badResponse", { cause: error });
    }
  };

  let result = matchAssociation(await search(building.street), building);
  const short = streetWithoutType(building.street);
  if (result.candidates.length === 0 && short !== building.street) {
    result = matchAssociation(await search(short), building);
  }
  return { ...result, accountFailed };
}
