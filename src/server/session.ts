// The signed-in user. TEMPORARY until e-mail login (phase 1, step 4):
// in development a seed user stands in (DEV_USER_EMAIL, default: the
// chairman); in production nobody is signed in yet.
import { eq } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db/client";
import { users } from "@/db/schema";

export type CurrentUser = Pick<
  typeof users.$inferSelect,
  "id" | "name" | "email" | "locale" | "isSystemAdmin"
>;

const DEV_DEFAULT_EMAIL = "chairman@example.test";

export async function getCurrentUser(
  db: DbOrTx = getDb(),
): Promise<CurrentUser | null> {
  if (process.env.NODE_ENV === "production") return null;
  const email = process.env.DEV_USER_EMAIL ?? DEV_DEFAULT_EMAIL;
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      locale: users.locale,
      isSystemAdmin: users.isSystemAdmin,
    })
    .from(users)
    .where(eq(users.email, email));
  return user ?? null;
}
