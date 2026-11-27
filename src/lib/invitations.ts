// Who may invite whom (docs/data-model.md, "Права доступа"). Pure: used by
// the server actions to check and by the invitation page to show only the
// choices the user has.
import {
  BUILDING_ROLES,
  type BuildingRole,
  type MemberRelation,
} from "@/db/schema/enums";
import {
  can,
  type ApartmentAction,
  type BuildingAccess,
  type BuildingAction,
} from "./permissions";

export type InvitationTarget =
  | { kind: "building_role"; role: BuildingRole }
  | {
      kind: "apartment_member";
      relation: MemberRelation;
      apartmentId: string;
      makeRepresentative?: boolean;
    };

/** The permission needed to send (or revoke) an invitation. */
export function invitationPermission(target: InvitationTarget): {
  action: BuildingAction | ApartmentAction;
  apartmentId?: string;
} {
  if (target.kind === "building_role") {
    if (target.role === "chairman") return { action: "chairman.assign" };
    if (target.role === "board_member") return { action: "board.manage" };
    return { action: "building.manage" }; // accountant
  }
  // Owners are managed by the board; residents by owners (and the board)
  return target.relation === "owner"
    ? { action: "building.manage" }
    : { action: "members.invite", apartmentId: target.apartmentId };
}

export function canInvite(
  access: BuildingAccess,
  target: InvitationTarget,
): boolean {
  const { action, apartmentId } = invitationPermission(target);
  return can(access, action, apartmentId);
}

type Apartment = { id: string; number: string };

export type InviteOptions = {
  roles: BuildingRole[];
  /** Apartments the user may invite owners to (the board: all). */
  ownerApartments: Apartment[];
  /** Apartments the user may invite residents to. */
  residentApartments: Apartment[];
};

/** What the invitation form offers; `null` if the user may invite no one. */
export function inviteOptions(
  access: BuildingAccess,
  apartments: Apartment[],
): InviteOptions | null {
  const roles = BUILDING_ROLES.filter((role) =>
    canInvite(access, { kind: "building_role", role }),
  );
  const forRelation = (relation: MemberRelation) =>
    apartments.filter((a) =>
      canInvite(access, {
        kind: "apartment_member",
        relation,
        apartmentId: a.id,
      }),
    );
  const options = {
    roles,
    ownerApartments: forRelation("owner"),
    residentApartments: forRelation("resident"),
  };
  const empty =
    roles.length === 0 &&
    options.ownerApartments.length === 0 &&
    options.residentApartments.length === 0;
  return empty ? null : options;
}

/**
 * May the user take this role away? The same permission as inviting to it;
 * the chairman is never removed, only replaced by a new one.
 */
export function canRemoveRole(
  access: BuildingAccess,
  role: BuildingRole,
): boolean {
  return (
    role !== "chairman" && canInvite(access, { kind: "building_role", role })
  );
}
