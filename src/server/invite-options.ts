// What the signed-in user may invite to a building (for the invitation page
// and the profile link). The server actions check again on send.
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { apartments } from "@/db/schema";
import { inviteOptions, type InviteOptions } from "@/lib/invitations";
import type { BuildingAccess } from "@/lib/permissions";
import { getBuildingAccess } from "./access";
import type { CurrentUser } from "./session";

export async function getInviteOptions(
  db: DbOrTx,
  user: Pick<CurrentUser, "id" | "isSystemAdmin">,
  buildingId: string,
): Promise<{ access: BuildingAccess; options: InviteOptions | null }> {
  const [access, rows] = await Promise.all([
    getBuildingAccess(db, user, buildingId),
    db
      .select({ id: apartments.id, number: apartments.number })
      .from(apartments)
      .where(eq(apartments.buildingId, buildingId)),
  ]);
  // "2" before "10", "12a" after "12"
  rows.sort((a, b) =>
    a.number.localeCompare(b.number, undefined, { numeric: true }),
  );
  return { access, options: inviteOptions(access, rows) };
}
