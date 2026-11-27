// Buildings a user belongs to, with their roles there: board roles
// (building_roles) and current apartment memberships (owner / resident).
import { and, eq, isNull } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartmentMembers,
  apartments,
  buildingRoles,
  buildings,
  type BuildingRole,
  type MemberRelation,
} from "@/db/schema";

type UserApartment = {
  id: string;
  number: string;
  relation: MemberRelation;
  isVotingRepresentative: boolean;
};

export type UserBuilding = {
  id: string;
  kuName: string;
  address: string;
  roles: BuildingRole[];
  apartments: UserApartment[];
};

/**
 * `allBuildings`: system admins see every building of the installation (to
 * appoint chairmen); their content rights still come from their own roles.
 */
export async function getUserBuildings(
  db: DbOrTx,
  userId: string,
  { allBuildings = false }: { allBuildings?: boolean } = {},
): Promise<UserBuilding[]> {
  const [allRows, roleRows, memberRows] = await Promise.all([
    allBuildings
      ? db
          .select({
            id: buildings.id,
            kuName: buildings.kuName,
            address: buildings.address,
          })
          .from(buildings)
      : Promise.resolve([]),
    db
      .select({
        id: buildings.id,
        kuName: buildings.kuName,
        address: buildings.address,
        role: buildingRoles.role,
      })
      .from(buildingRoles)
      .innerJoin(buildings, eq(buildings.id, buildingRoles.buildingId))
      .where(eq(buildingRoles.userId, userId)),
    db
      .select({
        id: buildings.id,
        kuName: buildings.kuName,
        address: buildings.address,
        apartmentId: apartments.id,
        number: apartments.number,
        relation: apartmentMembers.relation,
        isVotingRepresentative: apartmentMembers.isVotingRepresentative,
      })
      .from(apartmentMembers)
      .innerJoin(apartments, eq(apartments.id, apartmentMembers.apartmentId))
      .innerJoin(buildings, eq(buildings.id, apartments.buildingId))
      .where(
        and(
          eq(apartmentMembers.userId, userId),
          isNull(apartmentMembers.validTo),
        ),
      ),
  ]);

  const result = new Map<string, UserBuilding>();
  const entry = (b: { id: string; kuName: string; address: string }) => {
    let building = result.get(b.id);
    if (!building) {
      building = { ...b, roles: [], apartments: [] };
      result.set(b.id, building);
    }
    return building;
  };

  for (const b of allRows) entry(b);
  for (const { role, ...b } of roleRows) entry(b).roles.push(role);
  for (const {
    apartmentId,
    number,
    relation,
    isVotingRepresentative,
    ...b
  } of memberRows) {
    entry(b).apartments.push({
      id: apartmentId,
      number,
      relation,
      isVotingRepresentative,
    });
  }

  return [...result.values()].sort((x, y) => x.kuName.localeCompare(y.kuName));
}
