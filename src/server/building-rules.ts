// Rules of a building (phase 1, step 7). No permission checks here: the page
// and the action check `building.manage`.
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { buildingRules } from "@/db/schema";
import { parseBuildingRules, type BuildingRules } from "@/lib/building/rules";

/** The building's rules with defaults filled in. */
export async function getBuildingRules(
  db: DbOrTx,
  buildingId: string,
): Promise<BuildingRules> {
  const [row] = await db
    .select({ rules: buildingRules.rules })
    .from(buildingRules)
    .where(eq(buildingRules.buildingId, buildingId));
  return parseBuildingRules(row?.rules);
}

/** Saves the rules (creates the row for a building that has none). */
export async function saveBuildingRules(
  db: DbOrTx,
  buildingId: string,
  rules: BuildingRules,
  userId: string,
): Promise<void> {
  await db
    .insert(buildingRules)
    .values({ buildingId, rules, updatedBy: userId })
    .onConflictDoUpdate({
      target: buildingRules.buildingId,
      set: { rules, updatedBy: userId, updatedAt: new Date() },
    });
}
