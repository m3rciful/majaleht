// The board and the accountant of a building (phase 1, step 7). No permission
// checks here: the page and the action check them.
import { asc, eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { buildingRoles, users, type BuildingRole } from "@/db/schema";

export type BoardEntry = {
  /** building_roles.id */
  id: string;
  role: BuildingRole;
  name: string;
  email: string;
};

/** Roles of a building: chairman, board members, accountant; by name. */
export async function listBuildingRoles(
  db: DbOrTx,
  buildingId: string,
): Promise<BoardEntry[]> {
  return db
    .select({
      id: buildingRoles.id,
      role: buildingRoles.role,
      name: users.name,
      email: users.email,
    })
    .from(buildingRoles)
    .innerJoin(users, eq(users.id, buildingRoles.userId))
    .where(eq(buildingRoles.buildingId, buildingId))
    .orderBy(asc(buildingRoles.role), asc(users.name));
}

/** One role's building and kind (to check who may remove it). */
export async function findBuildingRole(
  db: DbOrTx,
  id: string,
): Promise<{ buildingId: string; role: BuildingRole } | null> {
  const [row] = await db
    .select({ buildingId: buildingRoles.buildingId, role: buildingRoles.role })
    .from(buildingRoles)
    .where(eq(buildingRoles.id, id));
  return row ?? null;
}

/**
 * Takes a role away. The row is deleted, like when a new chairman replaces
 * the old one (building_roles keeps no history).
 */
export async function removeBuildingRole(db: DbOrTx, id: string) {
  await db.delete(buildingRoles).where(eq(buildingRoles.id, id));
}
