// Managing the people of an apartment from the apartment page (phase 1,
// step 8; docs/data-model.md, "Кто выдаёт права"). Pure: the server action
// and the page use the same rules.
import type { MemberPermission, MemberRelation } from "@/db/schema/enums";
import { can, grantablePermissions, type BuildingAccess } from "./permissions";

type Member = { userId: string; relation: MemberRelation };

/**
 * May the user change this member's permissions or take them off the
 * apartment? Only residents, never oneself, and only with `members.invite`.
 */
export function canManageMember(
  access: BuildingAccess,
  userId: string,
  apartmentId: string,
  member: Member,
): boolean {
  return (
    member.relation === "resident" &&
    member.userId !== userId &&
    can(access, "members.invite", apartmentId)
  );
}

/**
 * The member's permissions after a change. Only what the user may give can
 * change; building defaults are not stored as grants, and grants the user
 * cannot give stay as they are.
 */
export function nextMemberPermissions(
  access: BuildingAccess,
  apartmentId: string,
  current: MemberPermission[],
  requested: MemberPermission[],
): MemberPermission[] {
  const editable = grantablePermissions(access, apartmentId).filter(
    (p) => !access.residentDefaults.includes(p),
  );
  const kept = current.filter((p) => !editable.includes(p));
  const added = requested.filter((p) => editable.includes(p));
  return [...new Set([...kept, ...added])];
}
