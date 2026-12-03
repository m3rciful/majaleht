// Who gets which e-mail. Only active users who have not turned the kind
// off; the person who caused the event is left out.
import { sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import type { AppLocale } from "@/i18n/routing";
import { wants } from "./preferences";

export type Recipient = {
  id: string;
  email: string;
  name: string;
  locale: AppLocale;
};

const BOARD = sql`('chairman', 'board_member')`;

/**
 * A new announcement: the board, and the people of the building with an
 * apartment (in `staircaseId` if the announcement is for one staircase).
 */
export async function announcementRecipients(
  db: DbOrTx,
  buildingId: string,
  staircaseId: string | null,
  authorId: string,
): Promise<Recipient[]> {
  return db.execute<Recipient>(sql`
    select u.id, u.email, u.name, u.locale
    from users u
    where u.is_active and u.id <> ${authorId}
      and ${wants(sql`u.id`, "announcement")}
      and (
        exists (
          select 1 from building_roles r
          where r.user_id = u.id and r.building_id = ${buildingId}
            and r.role in ${BOARD})
        or exists (
          select 1 from apartment_members m
          join apartments a on a.id = m.apartment_id
          where m.user_id = u.id and a.building_id = ${buildingId}
            and m.valid_to is null
            ${staircaseId ? sql`and a.staircase_id = ${staircaseId}` : sql``})
      )
    order by u.email`) as unknown as Promise<Recipient[]>;
}

/** A new fault report: the board (`faults.manage`). */
export async function boardRecipients(
  db: DbOrTx,
  buildingId: string,
  exceptUserId: string,
): Promise<Recipient[]> {
  return db.execute<Recipient>(sql`
    select distinct u.id, u.email, u.name, u.locale
    from users u
    join building_roles r on r.user_id = u.id
    where u.is_active and u.id <> ${exceptUserId}
      and r.building_id = ${buildingId} and r.role in ${BOARD}
      and ${wants(sql`u.id`, "fault_new")}
    order by u.email`) as unknown as Promise<Recipient[]>;
}

/** One user, if active and wanting `fault_status`, and not `exceptUserId`. */
export async function faultReporterRecipient(
  db: DbOrTx,
  reporterId: string | null,
  exceptUserId: string,
): Promise<Recipient | null> {
  if (!reporterId || reporterId === exceptUserId) return null;
  const [row] = await db.execute<Recipient>(sql`
    select u.id, u.email, u.name, u.locale from users u
    where u.id = ${reporterId} and u.is_active
      and ${wants(sql`u.id`, "fault_status")}`);
  return (row as Recipient | undefined) ?? null;
}
