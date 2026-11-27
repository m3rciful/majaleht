// The signed-in user, from the Better Auth session cookie.
import { headers } from "next/headers";
import type { users } from "@/db/schema";
import { getAuth } from "./auth";

export type CurrentUser = Pick<
  typeof users.$inferSelect,
  "id" | "name" | "email" | "locale" | "isSystemAdmin"
>;

/**
 * `null` when nobody is signed in or the user was deactivated.
 * Reads request headers first: a dynamic API, so `next build` never reaches
 * the database here (render inside <Suspense>).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session || session.user.isActive === false) return null;

  const { id, name, email, locale, isSystemAdmin } = session.user;
  return {
    id,
    name,
    email,
    locale: (locale ?? "en") as CurrentUser["locale"],
    isSystemAdmin: isSystemAdmin ?? false,
  };
}
