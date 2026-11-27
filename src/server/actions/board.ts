"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { invitationPermission } from "@/lib/invitations";
import { requirePermission } from "../access";
import { findBuildingRole, removeBuildingRole } from "../board";

/**
 * Takes a board member or the accountant off their role. It needs the same
 * permission as inviting to that role. The chairman is not removed here, only
 * replaced by a new chairman's invitation.
 */
export async function removeBuildingRoleAction(roleId: unknown) {
  const id = z.uuid().parse(roleId);
  const db = getDb();
  const role = await findBuildingRole(db, id);
  if (!role) throw new Error("Unknown role");
  if (role.role === "chairman") throw new Error("The chairman is replaced");
  await requirePermission(
    role.buildingId,
    invitationPermission({ kind: "building_role", role: role.role }).action,
  );
  await removeBuildingRole(db, id);
  refresh();
}
