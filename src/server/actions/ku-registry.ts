"use server";

// The board compares the KÜ of its building with Äriregister, using the
// building's account, and takes over the registry's name and code.
import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import {
  compareKu,
  kuQuery,
  type KuComparison,
} from "@/lib/building/ku-registry";
import type { RikQuery } from "@/lib/registry/rik";
import { requirePermission } from "../access";
import { getBuildingCredential } from "../building-credentials";
import { getStoredKu, setBuildingKu } from "../ku-registry";
import { RegistryError, searchWithRikAccount } from "../registry";
import { registryOptions } from "../registry-options";

type Failure =
  | { status: "noAccount" | "unreadable" | "unavailable" }
  | { status: "refused"; message: string };

async function search(buildingId: string, query: RikQuery) {
  const account = await getBuildingCredential(getDb(), buildingId, "rik");
  if (!account) return { status: "noAccount" } as const;
  if (account.secret === null) return { status: "unreadable" } as const;
  try {
    const result = await searchWithRikAccount(
      { user: account.login, password: account.secret },
      query,
      await registryOptions(),
    );
    return result.ok
      ? ({ status: "ok", companies: result.companies } as const)
      : ({ status: "refused", message: result.message } as const);
  } catch (error) {
    if (!(error instanceof RegistryError)) throw error;
    console.warn("Äriregister search failed:", error.message);
    return { status: "unavailable" } as const;
  }
}

export type CompareKuResult = KuComparison | Failure;

/** The building's KÜ in Äriregister, by its registry code or its name. */
export async function compareKuAction(
  buildingId: unknown,
): Promise<CompareKuResult> {
  const id = z.uuid().parse(buildingId);
  await requirePermission(id, "building.manage");
  const ku = await getStoredKu(getDb(), id);
  if (!ku) throw new Error("Building not found");
  const result = await search(id, kuQuery(ku));
  return result.status === "ok" ? compareKu(ku, result.companies) : result;
}

export type ApplyKuResult =
  { status: "saved" } | { status: "notFound" } | Failure;

/**
 * Takes over the name and code of the company with `regCode`. Asks
 * Äriregister again: nothing the browser sends is stored.
 */
export async function applyKuAction(
  buildingId: unknown,
  regCode: unknown,
): Promise<ApplyKuResult> {
  const id = z.uuid().parse(buildingId);
  const code = z
    .string()
    .regex(/^\d{8}$/)
    .parse(regCode);
  await requirePermission(id, "building.manage");
  const result = await search(id, { regCode: code });
  if (result.status !== "ok") return result;
  const company = result.companies.find(
    (c) => c.regCode === code && c.status !== "K",
  );
  if (!company) return { status: "notFound" };
  await setBuildingKu(getDb(), id, {
    kuName: company.name,
    kuRegCode: company.regCode,
  });
  refresh();
  return { status: "saved" };
}
