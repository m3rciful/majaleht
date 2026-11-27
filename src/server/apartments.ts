// Apartments of a building for the board (phase 1, step 7). No permission
// checks here: the pages and actions check `building.manage`.
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartmentMembers,
  apartments,
  staircases,
  users,
  type ApartmentStatus,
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
    name: string;
    email: string;
    relation: MemberRelation;
    isVotingRepresentative: boolean;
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
  return { ...row, members };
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
