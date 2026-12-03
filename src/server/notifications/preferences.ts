// Which e-mails a user wants (`notification_preferences`): every kind is on
// until the user turns it off in the profile.
import { eq, sql, type SQL } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { notificationPreferences } from "@/db/schema";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/db/schema/enums";

export async function getNotificationPreferences(
  db: DbOrTx,
  userId: string,
): Promise<Record<NotificationKind, boolean>> {
  const rows = await db
    .select({
      kind: notificationPreferences.kind,
      enabled: notificationPreferences.enabled,
    })
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
  return Object.fromEntries(
    NOTIFICATION_KINDS.map((kind) => [
      kind,
      rows.find((r) => r.kind === kind)?.enabled ?? true,
    ]),
  ) as Record<NotificationKind, boolean>;
}

export async function setNotificationPreference(
  db: DbOrTx,
  userId: string,
  kind: NotificationKind,
  enabled: boolean,
): Promise<void> {
  await db
    .insert(notificationPreferences)
    .values({ userId, kind, enabled })
    .onConflictDoUpdate({
      target: [notificationPreferences.userId, notificationPreferences.kind],
      set: { enabled, updatedAt: new Date() },
    });
}

/** SQL condition: the user `userId` (a column) wants `kind`. */
export function wants(userId: SQL, kind: NotificationKind): SQL {
  return sql`not exists (
    select 1 from notification_preferences p
    where p.user_id = ${userId} and p.kind = ${kind} and not p.enabled)`;
}
