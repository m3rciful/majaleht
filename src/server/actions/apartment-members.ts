"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { MEMBER_PERMISSIONS } from "@/db/schema/enums";
import { canManageMember, nextMemberPermissions } from "@/lib/members";
import { getBuildingAccess } from "../access";
import {
  endMembership,
  findActiveMember,
  getApartment,
  setMemberPermissions,
} from "../apartments";
import { getCurrentUser } from "../session";

class NotAllowedError extends Error {}

/** The member, if the signed-in user may manage them (see canManageMember). */
async function managedMember(memberId: unknown) {
  const id = z.uuid().parse(memberId);
  const db = getDb();
  const user = await getCurrentUser();
  const member = await findActiveMember(db, id);
  if (!user || !member) throw new NotAllowedError("Not allowed");
  const access = await getBuildingAccess(db, user, member.buildingId);
  if (!canManageMember(access, user.id, member.apartmentId, member)) {
    throw new NotAllowedError("Not allowed");
  }
  return { db, id, user, access, member };
}

/**
 * Sets what a resident may do beyond the building defaults. Only the
 * permissions the user may give change (nextMemberPermissions).
 */
export async function updateMemberPermissionsAction(
  memberId: unknown,
  permissions: unknown,
): Promise<void> {
  const requested = z.array(z.enum(MEMBER_PERMISSIONS)).parse(permissions);
  const { db, id, user, access, member } = await managedMember(memberId);
  const apartment = await getApartment(db, member.apartmentId);
  const current = apartment?.members.find((m) => m.id === id)?.permissions;
  await setMemberPermissions(
    db,
    id,
    nextMemberPermissions(access, member.apartmentId, current ?? [], requested),
    user.id,
  );
  refresh();
}

/** Takes a resident off the apartment (moved out); the history stays. */
export async function removeResidentAction(memberId: unknown): Promise<void> {
  const { db, id } = await managedMember(memberId);
  await endMembership(db, id);
  refresh();
}
