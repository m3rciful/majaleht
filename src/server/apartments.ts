// Apartments of a building for the board (phase 1, step 7). No permission
// checks here: the pages and actions check `building.manage`.
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartmentMembers,
  apartments,
  memberPermissions,
  staircases,
  users,
  type ApartmentStatus,
  type MemberPermission,
  type MemberRelation,
} from "@/db/schema";
import type { ApartmentEdit } from "@/lib/building/apartment";

type ApartmentRow = {
  id: string;
  number: string;
  floor: number;
  rooms: number | null;
  areaM2: number | null;
  shareNumerator: number | null;
  shareDenominator: number | null;
  status: ApartmentStatus;
  owners: number;
  residents: number;
};

export type StaircaseWithApartments = {
  id: string;
  number: number;
  apartments: ApartmentRow[];
};

/** Staircases in order, each with its apartments from the top floor down. */
export async function listBuildingApartments(
  db: DbOrTx,
  buildingId: string,
): Promise<StaircaseWithApartments[]> {
  const count = (relation: MemberRelation) =>
    sql<number>`(count(*) filter (where ${apartmentMembers.relation} = ${relation}))::int`;
  const [stairs, rows] = await Promise.all([
    db
      .select({ id: staircases.id, number: staircases.number })
      .from(staircases)
      .where(eq(staircases.buildingId, buildingId))
      .orderBy(asc(staircases.number)),
    db
      .select({
        id: apartments.id,
        staircaseId: apartments.staircaseId,
        number: apartments.number,
        floor: apartments.floor,
        rooms: apartments.rooms,
        areaM2: apartments.areaM2,
        shareNumerator: apartments.shareNumerator,
        shareDenominator: apartments.shareDenominator,
        status: apartments.status,
        owners: count("owner"),
        residents: count("resident"),
      })
      .from(apartments)
      .leftJoin(
        apartmentMembers,
        and(
          eq(apartmentMembers.apartmentId, apartments.id),
          isNull(apartmentMembers.validTo),
        ),
      )
      .where(eq(apartments.buildingId, buildingId))
      .groupBy(apartments.id)
      .orderBy(asc(apartments.floor), asc(apartments.position)),
  ]);

  return stairs.map((s) => ({
    ...s,
    apartments: rows
      .filter((r) => r.staircaseId === s.id)
      .sort(
        (a, b) =>
          b.floor - a.floor ||
          a.number.localeCompare(b.number, undefined, { numeric: true }),
      ),
  }));
}

export type ApartmentDetails = Omit<ApartmentRow, "owners" | "residents"> & {
  buildingId: string;
  staircaseNumber: number;
  members: {
    /** apartment_members.id */
    id: string;
    userId: string;
    name: string;
    email: string;
    relation: MemberRelation;
    isVotingRepresentative: boolean;
    /** Given by an owner (member_permissions), without building defaults. */
    permissions: MemberPermission[];
  }[];
};

/** One apartment with its current owners and residents; null if unknown. */
export async function getApartment(
  db: DbOrTx,
  id: string,
): Promise<ApartmentDetails | null> {
  const [row] = await db
    .select({
      id: apartments.id,
      buildingId: apartments.buildingId,
      staircaseNumber: staircases.number,
      number: apartments.number,
      floor: apartments.floor,
      rooms: apartments.rooms,
      areaM2: apartments.areaM2,
      shareNumerator: apartments.shareNumerator,
      shareDenominator: apartments.shareDenominator,
      status: apartments.status,
    })
    .from(apartments)
    .innerJoin(staircases, eq(staircases.id, apartments.staircaseId))
    .where(eq(apartments.id, id));
  if (!row) return null;

  const members = await db
    .select({
      id: apartmentMembers.id,
      userId: apartmentMembers.userId,
      name: users.name,
      email: users.email,
      relation: apartmentMembers.relation,
      isVotingRepresentative: apartmentMembers.isVotingRepresentative,
    })
    .from(apartmentMembers)
    .innerJoin(users, eq(users.id, apartmentMembers.userId))
    .where(
      and(
        eq(apartmentMembers.apartmentId, id),
        isNull(apartmentMembers.validTo),
      ),
    )
    .orderBy(asc(apartmentMembers.relation), asc(users.name));
  const granted =
    members.length === 0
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
              members.map((m) => m.id),
            ),
          );
  return {
    ...row,
    members: members.map((m) => ({
      ...m,
      permissions: granted
        .filter((g) => g.memberId === m.id)
        .map((g) => g.permission),
    })),
  };
}

/** Saves the edit; a status change records when and by whom. */
export async function updateApartment(
  db: DbOrTx,
  id: string,
  edit: ApartmentEdit,
  userId: string,
): Promise<void> {
  await db
    .update(apartments)
    .set({
      ...edit,
      statusChangedAt: sql`case when ${apartments.status} = ${edit.status} then ${apartments.statusChangedAt} else now() end`,
      statusChangedBy: sql`case when ${apartments.status} = ${edit.status} then ${apartments.statusChangedBy} else ${userId} end`,
    })
    .where(eq(apartments.id, id));
}

const activeMember = (id: string) =>
  and(eq(apartmentMembers.id, id), isNull(apartmentMembers.validTo));

/** A current member's apartment and building (to check permissions). */
export async function findActiveMember(
  db: DbOrTx,
  memberId: string,
): Promise<{
  apartmentId: string;
  buildingId: string;
  userId: string;
  relation: MemberRelation;
} | null> {
  const [row] = await db
    .select({
      apartmentId: apartmentMembers.apartmentId,
      userId: apartmentMembers.userId,
      buildingId: apartments.buildingId,
      relation: apartmentMembers.relation,
    })
    .from(apartmentMembers)
    .innerJoin(apartments, eq(apartments.id, apartmentMembers.apartmentId))
    .where(activeMember(memberId));
  return row ?? null;
}

/**
 * Makes a current owner the voting representative of their apartment; the
 * previous representative stops being one. False if not a current owner.
 */
export async function setVotingRepresentative(
  db: DbOrTx,
  memberId: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [member] = await tx
      .select({ apartmentId: apartmentMembers.apartmentId })
      .from(apartmentMembers)
      .where(
        and(activeMember(memberId), eq(apartmentMembers.relation, "owner")),
      )
      .for("update");
    if (!member) return false;
    // Unset first: at most one active representative (partial unique index)
    await tx
      .update(apartmentMembers)
      .set({ isVotingRepresentative: false })
      .where(
        and(
          eq(apartmentMembers.apartmentId, member.apartmentId),
          isNull(apartmentMembers.validTo),
          eq(apartmentMembers.isVotingRepresentative, true),
        ),
      );
    await tx
      .update(apartmentMembers)
      .set({ isVotingRepresentative: true })
      .where(eq(apartmentMembers.id, memberId));
    return true;
  });
}

/**
 * Takes a person off an apartment (moved out, sold): the row stays with
 * `valid_to` = today, so the history is kept. If the voting representative
 * leaves and one owner remains, that owner becomes the representative.
 */
export async function endMembership(
  db: DbOrTx,
  memberId: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [ended] = await tx
      .update(apartmentMembers)
      .set({
        validTo: sql`greatest(${apartmentMembers.validFrom}, current_date)`,
      })
      .where(activeMember(memberId))
      .returning({
        apartmentId: apartmentMembers.apartmentId,
        wasRepresentative: apartmentMembers.isVotingRepresentative,
      });
    if (!ended) return false;
    if (ended.wasRepresentative) {
      const owners = await tx
        .select({ id: apartmentMembers.id })
        .from(apartmentMembers)
        .where(
          and(
            eq(apartmentMembers.apartmentId, ended.apartmentId),
            isNull(apartmentMembers.validTo),
            eq(apartmentMembers.relation, "owner"),
          ),
        );
      if (owners.length === 1) {
        await tx
          .update(apartmentMembers)
          .set({ isVotingRepresentative: true })
          .where(eq(apartmentMembers.id, owners[0]!.id));
      }
    }
    return true;
  });
}

/** Replaces the permissions an owner gave to a member. */
export async function setMemberPermissions(
  db: DbOrTx,
  memberId: string,
  permissions: MemberPermission[],
  grantedBy: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(memberPermissions)
      .where(
        and(
          eq(memberPermissions.memberId, memberId),
          permissions.length === 0
            ? undefined
            : notInArray(memberPermissions.permission, permissions),
        ),
      );
    if (permissions.length > 0) {
      await tx
        .insert(memberPermissions)
        .values(
          permissions.map((permission) => ({
            memberId,
            permission,
            grantedBy,
          })),
        )
        .onConflictDoNothing();
    }
  });
}
