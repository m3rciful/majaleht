// Fault reports of a building (phase 2, step 4). The data functions do not
// check permissions: pages use getFaultViewer and canSeeFault, actions use
// requirePermission. Who sees what: src/lib/faults.ts.
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartments,
  buildingRoles,
  faultReportComments,
  faultReportPhotos,
  faultReports,
  files,
  users,
  type FaultStatus,
} from "@/db/schema";
import {
  isFaultParticipant,
  OPEN_STATUSES,
  type FaultValues,
} from "@/lib/faults";
import { can, type BuildingAccess } from "@/lib/permissions";
import { getBuildingAccess } from "./access";
import { getBuildingRules } from "./building-rules";
import { getCurrentUser } from "./session";
import type { StoredFile } from "./storage";

/** How the signed-in user reads the reports of a building. */
export type FaultViewer = {
  userId: string;
  access: BuildingAccess;
  canManage: boolean;
  /** May report a fault in common areas. */
  canReportCommon: boolean;
};

/**
 * For pages and the photo route: the signed-in user's view of the
 * building's reports, or null if they may not read any (show a 404).
 */
export async function getFaultViewer(
  db: DbOrTx,
  buildingId: string,
): Promise<FaultViewer | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const access = await getBuildingAccess(db, user, buildingId);
  if (!can(access, "faults.read")) return null;
  return {
    userId: user.id,
    access,
    canManage: can(access, "faults.manage"),
    canReportCommon: can(access, "faults.create"),
  };
}

/** Reports the viewer may see (see canSeeFault). */
function visibleTo(viewer: FaultViewer): SQL | undefined {
  if (viewer.canManage) return undefined;
  const own = viewer.access.memberships.map((m) => m.apartmentId);
  return or(
    isNull(faultReports.apartmentId),
    eq(faultReports.reporterId, viewer.userId),
    own.length > 0 ? inArray(faultReports.apartmentId, own) : undefined,
  );
}

export type FaultSummary = {
  id: string;
  title: string;
  category: string;
  status: FaultStatus;
  /** null = common areas. */
  apartmentNumber: string | null;
  createdAt: Date;
  photoCount: number;
  commentCount: number;
};

/** Open (new, in progress) or closed reports, newest first. */
export async function listFaults(
  db: DbOrTx,
  buildingId: string,
  viewer: FaultViewer,
  show: "open" | "closed",
): Promise<FaultSummary[]> {
  const open = inArray(faultReports.status, [...OPEN_STATUSES]);
  return db
    .select({
      id: faultReports.id,
      title: faultReports.title,
      category: faultReports.category,
      status: faultReports.status,
      apartmentNumber: apartments.number,
      createdAt: faultReports.createdAt,
      photoCount: sql<number>`(select count(*)::int from ${faultReportPhotos}
        where ${faultReportPhotos.reportId} = ${faultReports.id})`,
      commentCount: sql<number>`(select count(*)::int from ${faultReportComments}
        where ${faultReportComments.reportId} = ${faultReports.id}
        and ${faultReportComments.statusTo} is null)`,
    })
    .from(faultReports)
    .leftJoin(apartments, eq(apartments.id, faultReports.apartmentId))
    .where(
      and(
        eq(faultReports.buildingId, buildingId),
        show === "open" ? open : sql`not ${open}`,
        visibleTo(viewer),
      ),
    )
    .orderBy(desc(faultReports.createdAt), desc(faultReports.id));
}

export type FaultHistoryEntry = {
  id: string;
  /** null: unknown (deleted) or hidden from this viewer. */
  authorName: string | null;
  authorIsBoard: boolean;
  body: string | null;
  statusFrom: FaultStatus | null;
  statusTo: FaultStatus | null;
  createdAt: Date;
};

export type FaultDetails = Omit<FaultSummary, "photoCount" | "commentCount"> & {
  apartmentId: string | null;
  description: string;
  locationNote: string | null;
  /** Shown to participants only. */
  reporterName: string | null;
  photos: { id: string; width: number; height: number }[];
  /** Oldest first. */
  history: FaultHistoryEntry[];
  /** The viewer comments and sees names. */
  isParticipant: boolean;
};

/**
 * The building and the people who decide who sees a report, for checks
 * before loading it (pages, actions, the photo route).
 */
export async function getFaultRef(
  db: DbOrTx,
  id: string,
): Promise<{
  buildingId: string;
  apartmentId: string | null;
  reporterId: string | null;
} | null> {
  const [row] = await db
    .select({
      buildingId: faultReports.buildingId,
      apartmentId: faultReports.apartmentId,
      reporterId: faultReports.reporterId,
    })
    .from(faultReports)
    .where(eq(faultReports.id, id));
  return row ?? null;
}

/**
 * One report with its photos and history. The caller has checked that the
 * viewer may see it (canSeeFault). Other residents reading a common-area
 * report see the names of board members only.
 */
export async function getFault(
  db: DbOrTx,
  buildingId: string,
  id: string,
  viewer: FaultViewer,
): Promise<FaultDetails | null> {
  const [row] = await db
    .select({
      id: faultReports.id,
      title: faultReports.title,
      description: faultReports.description,
      category: faultReports.category,
      status: faultReports.status,
      apartmentId: faultReports.apartmentId,
      apartmentNumber: apartments.number,
      locationNote: faultReports.locationNote,
      reporterId: faultReports.reporterId,
      reporterName: users.name,
      createdAt: faultReports.createdAt,
    })
    .from(faultReports)
    .leftJoin(apartments, eq(apartments.id, faultReports.apartmentId))
    .leftJoin(users, eq(users.id, faultReports.reporterId))
    .where(
      and(eq(faultReports.id, id), eq(faultReports.buildingId, buildingId)),
    );
  if (!row) return null;

  const [photos, entries] = await Promise.all([
    db
      .select({
        id: faultReportPhotos.id,
        width: faultReportPhotos.width,
        height: faultReportPhotos.height,
      })
      .from(faultReportPhotos)
      .where(eq(faultReportPhotos.reportId, id))
      .orderBy(asc(faultReportPhotos.position)),
    db
      .select({
        id: faultReportComments.id,
        authorId: faultReportComments.authorId,
        authorName: users.name,
        body: faultReportComments.body,
        statusFrom: faultReportComments.statusFrom,
        statusTo: faultReportComments.statusTo,
        createdAt: faultReportComments.createdAt,
      })
      .from(faultReportComments)
      .leftJoin(users, eq(users.id, faultReportComments.authorId))
      .where(eq(faultReportComments.reportId, id))
      .orderBy(asc(faultReportComments.createdAt)),
  ]);

  const authorIds = [
    ...new Set(entries.flatMap((e) => (e.authorId ? [e.authorId] : []))),
  ];
  const board = new Set(
    authorIds.length === 0
      ? []
      : (
          await db
            .select({ userId: buildingRoles.userId })
            .from(buildingRoles)
            .where(
              and(
                eq(buildingRoles.buildingId, buildingId),
                inArray(buildingRoles.userId, authorIds),
                inArray(buildingRoles.role, ["chairman", "board_member"]),
              ),
            )
        ).map((r) => r.userId),
  );

  const { reporterId, reporterName, ...report } = row;
  const isParticipant = isFaultParticipant(viewer.access, viewer.userId, {
    apartmentId: row.apartmentId,
    reporterId,
  });
  return {
    ...report,
    reporterName: isParticipant ? reporterName : null,
    photos,
    history: entries.map(({ authorId, authorName, ...entry }) => {
      const authorIsBoard = authorId !== null && board.has(authorId);
      return {
        ...entry,
        authorIsBoard,
        authorName: isParticipant || authorIsBoard ? authorName : null,
      };
    }),
    isParticipant,
  };
}

/** The stored file of a photo of the report. */
export async function getFaultPhotoFile(
  db: DbOrTx,
  reportId: string,
  photoId: string,
): Promise<{ storageKey: string; mime: string; sizeBytes: number } | null> {
  const [row] = await db
    .select({
      storageKey: files.storageKey,
      mime: files.mime,
      sizeBytes: files.sizeBytes,
    })
    .from(faultReportPhotos)
    .innerJoin(files, eq(files.id, faultReportPhotos.fileId))
    .where(
      and(
        eq(faultReportPhotos.id, photoId),
        eq(faultReportPhotos.reportId, reportId),
      ),
    );
  return row ?? null;
}

/** Apartments of the building by number ("2" before "10"), for the form. */
export async function listApartmentChoices(
  db: DbOrTx,
  buildingId: string,
): Promise<{ id: string; number: string }[]> {
  const rows = await db
    .select({ id: apartments.id, number: apartments.number })
    .from(apartments)
    .where(eq(apartments.buildingId, buildingId));
  return rows.sort((a, b) =>
    a.number.localeCompare(b.number, undefined, { numeric: true }),
  );
}

/** Whether the category is one of the building's (rules). */
export async function isFaultCategory(
  db: DbOrTx,
  buildingId: string,
  category: string,
): Promise<boolean> {
  const rules = await getBuildingRules(db, buildingId);
  return rules.faultCategories.includes(category);
}

/** A processed photo written to storage, ready to be recorded. */
export type StoredPhoto = StoredFile & {
  sizeBytes: number;
  width: number;
  height: number;
};

/** A new report with its photos; returns its id. */
export async function createFault(
  db: DbOrTx,
  buildingId: string,
  values: FaultValues,
  photos: StoredPhoto[],
  userId: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(faultReports)
      .values({ ...values, buildingId, reporterId: userId })
      .returning({ id: faultReports.id });
    const reportId = row!.id;
    for (const [i, photo] of photos.entries()) {
      const [stored] = await tx
        .insert(files)
        .values({
          buildingId,
          storageKey: photo.storageKey,
          sha256: photo.sha256,
          originalName: `photo-${i + 1}.jpg`,
          mime: "image/jpeg",
          sizeBytes: photo.sizeBytes,
          uploadedBy: userId,
        })
        .returning({ id: files.id });
      await tx.insert(faultReportPhotos).values({
        reportId,
        fileId: stored!.id,
        position: i,
        width: photo.width,
        height: photo.height,
      });
    }
    return reportId;
  });
}

/** A comment on a report of the building; false if there is none. */
export async function addFaultComment(
  db: DbOrTx,
  buildingId: string,
  reportId: string,
  body: string,
  userId: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(faultReports)
      .set({ updatedAt: new Date() })
      .where(
        and(
          eq(faultReports.id, reportId),
          eq(faultReports.buildingId, buildingId),
        ),
      )
      .returning({ id: faultReports.id });
    if (!row) return false;
    await tx
      .insert(faultReportComments)
      .values({ reportId, authorId: userId, body });
    return true;
  });
}

/**
 * Sets the status and records the change with the note in the history. The
 * same status with a note is just a comment; without one nothing happens.
 * false if there is no such report.
 */
/** What setFaultStatus wrote: a status change, only a note, or nothing. */
export type FaultStatusResult = "missing" | "unchanged" | "changed" | "noted";

export async function setFaultStatus(
  db: DbOrTx,
  buildingId: string,
  reportId: string,
  status: FaultStatus,
  note: string | null,
  userId: string,
): Promise<FaultStatusResult> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ status: faultReports.status })
      .from(faultReports)
      .where(
        and(
          eq(faultReports.id, reportId),
          eq(faultReports.buildingId, buildingId),
        ),
      )
      .for("update");
    if (!current) return "missing";
    const changed = current.status !== status;
    if (!changed && note === null) return "unchanged";
    await tx
      .update(faultReports)
      .set({ status, updatedAt: new Date() })
      .where(eq(faultReports.id, reportId));
    await tx.insert(faultReportComments).values({
      reportId,
      authorId: userId,
      body: note,
      ...(changed ? { statusFrom: current.status, statusTo: status } : {}),
    });
    return changed ? "changed" : "noted";
  });
}

/**
 * Deletes a report with its history, photos and their file rows. Returns
 * the storage keys to remove from disk afterwards, or null if there is none.
 */
export async function deleteFault(
  db: DbOrTx,
  buildingId: string,
  id: string,
): Promise<string[] | null> {
  return db.transaction(async (tx) => {
    const stored = await tx
      .select({ id: files.id, storageKey: files.storageKey })
      .from(faultReportPhotos)
      .innerJoin(files, eq(files.id, faultReportPhotos.fileId))
      .innerJoin(faultReports, eq(faultReports.id, faultReportPhotos.reportId))
      .where(
        and(eq(faultReports.id, id), eq(faultReports.buildingId, buildingId)),
      );
    const deleted = await tx
      .delete(faultReports)
      .where(
        and(eq(faultReports.id, id), eq(faultReports.buildingId, buildingId)),
      )
      .returning({ id: faultReports.id });
    if (deleted.length === 0) return null;
    if (stored.length > 0) {
      await tx.delete(files).where(
        inArray(
          files.id,
          stored.map((f) => f.id),
        ),
      );
    }
    return stored.map((f) => f.storageKey);
  });
}
