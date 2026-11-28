// Announcements of a building (phase 2, step 1). The data functions do not
// check permissions: pages use getAnnouncementReader, actions use
// requirePermission. What a reader sees is decided by `AnnouncementScope`.
import { and, desc, eq, gte, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { announcements, apartments, staircases, users } from "@/db/schema";
import { isExpired, type AnnouncementValues } from "@/lib/announcements";
import { can, type BuildingAccess } from "@/lib/permissions";
import { getBuildingAccess } from "./access";
import { getCurrentUser } from "./session";

/**
 * Who reads: the board sees everything (also expired and other staircases'),
 * people of the building see the whole building's announcements and those
 * of the staircases where they have an apartment, until `visibleUntil`.
 */
export type AnnouncementScope =
  { all: true } | { all: false; staircaseIds: string[] };

export async function getAnnouncementScope(
  db: DbOrTx,
  access: BuildingAccess,
): Promise<AnnouncementScope> {
  if (
    access.roles.includes("chairman") ||
    access.roles.includes("board_member")
  ) {
    return { all: true };
  }
  const apartmentIds = access.memberships.map((m) => m.apartmentId);
  if (apartmentIds.length === 0) return { all: false, staircaseIds: [] };
  const rows = await db
    .selectDistinct({ staircaseId: apartments.staircaseId })
    .from(apartments)
    .where(inArray(apartments.id, apartmentIds));
  return { all: false, staircaseIds: rows.map((r) => r.staircaseId) };
}

function visibleTo(scope: AnnouncementScope, today: string): SQL | undefined {
  if (scope.all) return undefined;
  const staircase =
    scope.staircaseIds.length === 0
      ? isNull(announcements.staircaseId)
      : or(
          isNull(announcements.staircaseId),
          inArray(announcements.staircaseId, scope.staircaseIds),
        );
  return and(
    staircase,
    or(
      isNull(announcements.visibleUntil),
      gte(announcements.visibleUntil, today),
    ),
  );
}

const columns = {
  id: announcements.id,
  title: announcements.title,
  body: announcements.body,
  isPinned: announcements.isPinned,
  visibleUntil: announcements.visibleUntil,
  publishedAt: announcements.publishedAt,
  staircaseId: announcements.staircaseId,
  staircaseNumber: staircases.number,
  authorName: users.name,
};

export type Announcement = {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  visibleUntil: string | null;
  publishedAt: Date;
  staircaseId: string | null;
  staircaseNumber: number | null;
  authorName: string | null;
  /** Past `visibleUntil`: only the board still sees it. */
  isExpired: boolean;
};

/** Pinned first, then the newest. */
export async function listAnnouncements(
  db: DbOrTx,
  buildingId: string,
  scope: AnnouncementScope,
  today: string,
  { limit = 50 }: { limit?: number } = {},
): Promise<Announcement[]> {
  const rows = await db
    .select(columns)
    .from(announcements)
    .leftJoin(staircases, eq(staircases.id, announcements.staircaseId))
    .leftJoin(users, eq(users.id, announcements.authorId))
    .where(
      and(eq(announcements.buildingId, buildingId), visibleTo(scope, today)),
    )
    .orderBy(desc(announcements.isPinned), desc(announcements.publishedAt))
    .limit(limit);
  return rows.map((r) => ({
    ...r,
    isExpired: isExpired(r.visibleUntil, today),
  }));
}

/** One announcement, if the reader may see it. */
export async function getAnnouncement(
  db: DbOrTx,
  buildingId: string,
  id: string,
  scope: AnnouncementScope,
  today: string,
): Promise<Announcement | null> {
  const [row] = await db
    .select(columns)
    .from(announcements)
    .leftJoin(staircases, eq(staircases.id, announcements.staircaseId))
    .leftJoin(users, eq(users.id, announcements.authorId))
    .where(
      and(
        eq(announcements.id, id),
        eq(announcements.buildingId, buildingId),
        visibleTo(scope, today),
      ),
    );
  return row ? { ...row, isExpired: isExpired(row.visibleUntil, today) } : null;
}

/** The building an announcement belongs to (for permission checks). */
export async function getAnnouncementBuildingId(
  db: DbOrTx,
  id: string,
): Promise<string | null> {
  const [row] = await db
    .select({ buildingId: announcements.buildingId })
    .from(announcements)
    .where(eq(announcements.id, id));
  return row?.buildingId ?? null;
}

/** Staircases of the building, for the "who is it for" choice. */
export async function getBuildingStaircases(
  db: DbOrTx,
  buildingId: string,
): Promise<{ id: string; number: number }[]> {
  return db
    .select({ id: staircases.id, number: staircases.number })
    .from(staircases)
    .where(eq(staircases.buildingId, buildingId))
    .orderBy(staircases.number);
}

async function staircaseInBuilding(
  db: DbOrTx,
  buildingId: string,
  staircaseId: string | null,
): Promise<boolean> {
  if (staircaseId === null) return true;
  const [row] = await db
    .select({ id: staircases.id })
    .from(staircases)
    .where(
      and(
        eq(staircases.id, staircaseId),
        eq(staircases.buildingId, buildingId),
      ),
    );
  return row !== undefined;
}

type SaveResult = { status: "saved"; id: string } | { status: "badStaircase" };

export async function createAnnouncement(
  db: DbOrTx,
  buildingId: string,
  values: AnnouncementValues,
  userId: string,
): Promise<SaveResult> {
  if (!(await staircaseInBuilding(db, buildingId, values.staircaseId)))
    return { status: "badStaircase" };
  const [row] = await db
    .insert(announcements)
    .values({ ...values, buildingId, authorId: userId, updatedBy: userId })
    .returning({ id: announcements.id });
  return { status: "saved", id: row!.id };
}

/** Edits an announcement of the building; null if there is none. */
export async function updateAnnouncement(
  db: DbOrTx,
  buildingId: string,
  id: string,
  values: AnnouncementValues,
  userId: string,
): Promise<SaveResult | null> {
  if (!(await staircaseInBuilding(db, buildingId, values.staircaseId)))
    return { status: "badStaircase" };
  const [row] = await db
    .update(announcements)
    .set({ ...values, updatedBy: userId })
    .where(
      and(eq(announcements.id, id), eq(announcements.buildingId, buildingId)),
    )
    .returning({ id: announcements.id });
  return row ? { status: "saved", id: row.id } : null;
}

/** Deletes an announcement of the building; false if there is none. */
export async function deleteAnnouncement(
  db: DbOrTx,
  buildingId: string,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(announcements)
    .where(
      and(eq(announcements.id, id), eq(announcements.buildingId, buildingId)),
    )
    .returning({ id: announcements.id });
  return rows.length > 0;
}

export type AnnouncementReader = {
  scope: AnnouncementScope;
  canPublish: boolean;
};

/**
 * For pages: how the signed-in user reads the building's announcements,
 * or null if they may not (show a 404 or nothing).
 */
export async function getAnnouncementReader(
  db: DbOrTx,
  buildingId: string,
): Promise<AnnouncementReader | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const access = await getBuildingAccess(db, user, buildingId);
  if (!can(access, "announcements.read")) return null;
  return {
    scope: await getAnnouncementScope(db, access),
    canPublish: can(access, "announcements.publish"),
  };
}
