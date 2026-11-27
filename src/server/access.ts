// Loads a user's access to a building for `can()` (src/lib/permissions.ts).
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db/client";
import {
  apartmentMembers,
  apartments,
  buildingRoles,
  buildingRules,
  memberPermissions,
} from "@/db/schema";
import { parseBuildingRules } from "@/lib/building/rules";
import {
  can,
  type ApartmentAction,
  type BuildingAccess,
  type BuildingAction,
} from "@/lib/permissions";
import { getCurrentUser, type CurrentUser } from "./session";

export async function getBuildingAccess(
  db: DbOrTx,
  user: Pick<CurrentUser, "id" | "isSystemAdmin">,
  buildingId: string,
): Promise<BuildingAccess> {
  const [roles, memberships, [rules]] = await Promise.all([
    db
      .select({ role: buildingRoles.role })
      .from(buildingRoles)
      .where(
        and(
          eq(buildingRoles.buildingId, buildingId),
          eq(buildingRoles.userId, user.id),
        ),
      ),
    db
      .select({
        id: apartmentMembers.id,
        apartmentId: apartmentMembers.apartmentId,
        relation: apartmentMembers.relation,
        isVotingRepresentative: apartmentMembers.isVotingRepresentative,
      })
      .from(apartmentMembers)
      .innerJoin(apartments, eq(apartments.id, apartmentMembers.apartmentId))
      .where(
        and(
          eq(apartments.buildingId, buildingId),
          eq(apartmentMembers.userId, user.id),
          isNull(apartmentMembers.validTo),
        ),
      ),
    db
      .select({ rules: buildingRules.rules })
      .from(buildingRules)
      .where(eq(buildingRules.buildingId, buildingId)),
  ]);

  const granted =
    memberships.length === 0
      ? []
      : await db
          .select({
            memberId: memberPermissions.memberId,
            permission: memberPermissions.permission,
          })
          .from(memberPermissions)
          .where(
            inArray(
              memberPermissions.memberId,
              memberships.map((m) => m.id),
            ),
          );

  return {
    isSystemAdmin: user.isSystemAdmin,
    roles: roles.map((r) => r.role),
    memberships: memberships.map(({ id, ...m }) => ({
      ...m,
      permissions: granted
        .filter((g) => g.memberId === id)
        .map((g) => g.permission),
    })),
    residentDefaults: parseBuildingRules(rules?.rules)
      .residentDefaultPermissions,
  };
}

class PermissionError extends Error {
  constructor(action: string) {
    super(`Not allowed: ${action}`);
  }
}

/**
 * For pages: the signed-in user if they may do `action` in the building
 * (and apartment), otherwise null (show a 404).
 */
export async function getUserWithPermission(
  buildingId: string,
  action: BuildingAction | ApartmentAction,
  apartmentId?: string,
): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const access = await getBuildingAccess(getDb(), user, buildingId);
  return can(access, action, apartmentId) ? user : null;
}

/**
 * For server actions: the signed-in user if they may do `action` in the
 * building (and apartment), otherwise throws.
 */
export async function requirePermission(
  buildingId: string,
  action: BuildingAction | ApartmentAction,
  apartmentId?: string,
): Promise<CurrentUser> {
  const user = await getUserWithPermission(buildingId, action, apartmentId);
  if (!user) throw new PermissionError(action);
  return user;
}
