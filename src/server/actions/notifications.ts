"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { NOTIFICATION_KINDS } from "@/db/schema/enums";
import { setNotificationPreference } from "../notifications/preferences";
import { getCurrentUser } from "../session";

/** Turns one kind of e-mail on or off for the signed-in user. */
export async function setNotificationAction(
  kind: unknown,
  enabled: unknown,
): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");
  await setNotificationPreference(
    getDb(),
    user.id,
    z.enum(NOTIFICATION_KINDS).parse(kind),
    z.boolean().parse(enabled),
  );
}
