"use server";

// Building wizard: "find in the registries" (docs/roadmap.md Р4). System
// admins only, like the wizard itself.
import { cookies } from "next/headers";
import {
  draftFromRegistry,
  type RegistryDraft,
} from "@/lib/building/registry-draft";
import { buildingToday } from "@/lib/dates";
import { addressParts } from "@/lib/registry/address";
import type { BuildingCandidate } from "@/lib/registry/inads";
import type { RikCompany } from "@/lib/registry/rik";
import { REGISTRY_STUB_COOKIE, REGISTRY_STUB_URLS } from "@/lib/registry/stub";
import { requireSystemAdmin } from "../authz";
import {
  fetchEhrBuilding,
  findAssociation,
  RegistryError,
  searchBuildings,
} from "../registry";

/** e2e: the registry stub instead of the registries (development only). */
async function registryOptions() {
  if (process.env.NODE_ENV !== "development") return {};
  const stub = (await cookies()).has(REGISTRY_STUB_COOKIE);
  return stub ? { baseUrls: REGISTRY_STUB_URLS } : {};
}

type Failure = { ok: false; error: "unavailable" | "notFound" };

const failure = (error: unknown): Failure => {
  if (!(error instanceof RegistryError)) throw error;
  console.warn("Registry lookup failed:", error.message, error.cause ?? "");
  return {
    ok: false,
    error: error.reason === "notFound" ? "notFound" : "unavailable",
  };
};

export type SearchBuildingsResult =
  { ok: true; buildings: BuildingCandidate[] } | Failure;

/** Buildings matching a typed address (In-ADS). */
export async function searchRegistryBuildings(
  query: string,
): Promise<SearchBuildingsResult> {
  await requireSystemAdmin();
  try {
    return {
      ok: true,
      buildings: await searchBuildings(String(query), await registryOptions()),
    };
  } catch (error) {
    return failure(error);
  }
}

type Association = Pick<RikCompany, "name" | "regCode">;

export type LookupBuildingResult =
  | {
      ok: true;
      /** Registry name of the building, e.g. "Elamu 65krt". */
      name: string | null;
      draft: RegistryDraft;
      ku:
        | {
            ok: true;
            candidates: Association[];
            /** Preselected: certain (owns the building) or the only local one. */
            suggested: string | null;
            /** The KÜ owns the building (with a RIK account). */
            certain: boolean;
            accountFailed: boolean;
          }
        | Failure;
    }
  | Failure;

/**
 * Wizard answers for a building (Ehitisregister) and its KÜ (Äriregister).
 * The KÜ is searched by the street and number from EHR; if Äriregister fails,
 * the building data still come back.
 */
export async function lookupRegistryBuilding(
  ehrCode: string,
): Promise<LookupBuildingResult> {
  await requireSystemAdmin();
  const options = await registryOptions();
  let building;
  try {
    building = await fetchEhrBuilding(String(ehrCode), options);
  } catch (error) {
    return failure(error);
  }

  const { street, municipality } = addressParts(building.fullAddress);
  let ku: Extract<LookupBuildingResult, { ok: true }>["ku"];
  try {
    const found = await findAssociation(
      {
        street,
        municipality,
        adsOid: building.adsOid,
      },
      options,
    );
    ku = {
      ok: true,
      candidates: found.candidates.map(({ name, regCode }) => ({
        name,
        regCode,
      })),
      suggested: found.suggested?.regCode ?? null,
      certain: found.match !== null,
      accountFailed: found.accountFailed,
    };
  } catch (error) {
    ku = failure(error);
  }

  return {
    ok: true,
    name: building.name,
    // The KÜ is chosen in the wizard
    draft: draftFromRegistry(building, null, buildingToday()),
    ku,
  };
}
