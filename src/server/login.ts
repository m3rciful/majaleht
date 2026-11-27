// Who may receive a sign-in link. Registration is closed (docs/data-model.md):
// only existing, active users. For anyone else nothing is sent, and the form
// answers the same way, so it does not reveal who has an account.
import { and, eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { users } from "@/db/schema";

export async function findLoginRecipient(db: DbOrTx, email: string) {
  const [user] = await db
    .select({ id: users.id, locale: users.locale })
    .from(users)
    .where(
      and(
        eq(users.email, email.trim().toLowerCase()),
        eq(users.isActive, true),
      ),
    );
  return user ?? null;
}
