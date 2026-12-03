"use server";

// The building's Äriregister XML API account, for the board
// (`building.manage`). The password goes in, never out.
import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { buildings } from "@/db/schema";
import { rikAccountSchema } from "@/lib/building/credentials";
import { requirePermission } from "../access";
import {
  deleteBuildingCredential,
  getBuildingCredential,
  saveBuildingCredential,
} from "../building-credentials";
import { checkRikAccount, RegistryError } from "../registry";
import { registryOptions } from "../registry-options";

type Check =
  | { status: "ok" }
  | { status: "refused"; message: string }
  | { status: "unavailable" };

/** One paid search for the KÜ's own name. */
async function check(
  buildingId: string,
  account: { login: string; password: string },
): Promise<Check> {
  const [building] = await getDb()
    .select({ kuName: buildings.kuName })
    .from(buildings)
    .where(eq(buildings.id, buildingId));
  try {
    const result = await checkRikAccount(
      { user: account.login, password: account.password },
      building?.kuName ?? "korteriühistu",
      await registryOptions(),
    );
    return result.ok
      ? { status: "ok" }
      : { status: "refused", message: result.message };
  } catch (error) {
    if (!(error instanceof RegistryError)) throw error;
    console.warn("Äriregister account check failed:", error.message);
    return { status: "unavailable" };
  }
}

export type SaveRikAccountResult =
  | { status: "saved"; checked: boolean }
  | { status: "invalid"; fields: string[] }
  | { status: "refused"; message: string };

/**
 * Checks the account with Äriregister first: a refused one is not saved.
 * If Äriregister does not answer, it is saved unchecked.
 */
export async function saveRikAccountAction(
  buildingId: unknown,
  input: unknown,
): Promise<SaveRikAccountResult> {
  const id = z.uuid().parse(buildingId);
  const user = await requirePermission(id, "building.manage");
  const parsed = rikAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "invalid",
      fields: parsed.error.issues.map((i) => String(i.path[0])),
    };
  }
  const result = await check(id, parsed.data);
  if (result.status === "refused") return result;
  await saveBuildingCredential(
    getDb(),
    id,
    "rik",
    { login: parsed.data.login, secret: parsed.data.password },
    user.id,
  );
  refresh();
  return { status: "saved", checked: result.status === "ok" };
}

export type CheckRikAccountResult =
  Check | { status: "missing" | "unreadable" };

/** Checks the stored account. */
export async function checkRikAccountAction(
  buildingId: unknown,
): Promise<CheckRikAccountResult> {
  const id = z.uuid().parse(buildingId);
  await requirePermission(id, "building.manage");
  const stored = await getBuildingCredential(getDb(), id, "rik");
  if (!stored) return { status: "missing" };
  if (stored.secret === null) return { status: "unreadable" };
  return check(id, { login: stored.login, password: stored.secret });
}

export async function deleteRikAccountAction(
  buildingId: unknown,
): Promise<void> {
  const id = z.uuid().parse(buildingId);
  await requirePermission(id, "building.manage");
  await deleteBuildingCredential(getDb(), id, "rik");
  refresh();
}
