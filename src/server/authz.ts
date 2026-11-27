// Authorization helpers. The full permission check per building (roles,
// owner permissions) comes with roles and invitations (phase 1, step 6).
import { getCurrentUser, type CurrentUser } from "./session";

class ForbiddenError extends Error {
  constructor() {
    super("Forbidden");
  }
}

/** The signed-in system admin, or null for anyone else. */
export async function getSystemAdmin(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user?.isSystemAdmin ? user : null;
}

/** For server actions: throws unless a system admin is signed in. */
export async function requireSystemAdmin(): Promise<CurrentUser> {
  const admin = await getSystemAdmin();
  if (!admin) throw new ForbiddenError();
  return admin;
}
