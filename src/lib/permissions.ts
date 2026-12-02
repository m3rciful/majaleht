// The one permission check of the app (docs/data-model.md, "Права доступа").
// Pure: the caller loads the user's access to a building (src/server/access.ts)
// and asks `can(access, action, apartmentId?)`. Every server action and route
// handler checks permissions on the server.
import {
  MEMBER_PERMISSIONS,
  type BuildingRole,
  type MemberPermission,
  type MemberRelation,
} from "@/db/schema/enums";

type Membership = {
  apartmentId: string;
  relation: MemberRelation;
  isVotingRepresentative: boolean;
  /** Extra permissions given by an owner (member_permissions). */
  permissions: MemberPermission[];
};

/** What one user may do in one building. */
export type BuildingAccess = {
  isSystemAdmin: boolean;
  roles: BuildingRole[];
  /** Current memberships in apartments of this building. */
  memberships: Membership[];
  /** building_rules.resident_default_permissions */
  residentDefaults: MemberPermission[];
};

/** Actions for the whole building. */
const BUILDING_ACTIONS = {
  "announcements.read": "member",
  "documents.read": "member",
  /** Read fault reports about common areas. */
  "faults.read": "member",
  /** Documents with visibility "owners". */
  "documents.readOwners": "documents.owners",
  /** Report a fault in common areas. */
  "faults.create": "faults.create",
  "announcements.publish": "board",
  "faults.manage": "board",
  "documents.manage": "board",
  /** See and correct readings of all apartments, enter paper forms. */
  "readings.manage": "board",
  /** Read readings and export them (also the accountant). */
  "readings.export": "accounting",
  /** Staircases, apartments, vacancy, owners and representatives. */
  "building.manage": "board",
  /** Appoint and remove board members. */
  "board.manage": "chairman",
  /** Appoint the chairman. */
  "chairman.assign": "admin",
} as const;

/** Actions for one apartment (pass its id). */
const APARTMENT_ACTIONS = {
  "readings.submit": "readings.submit",
  "faults.createForApartment": "faults.create",
  /** Invite residents into the apartment and give them permissions. */
  "members.invite": "members.invite",
  "votes.cast": "votes.cast",
} as const;

export type BuildingAction = keyof typeof BUILDING_ACTIONS;
export type ApartmentAction = keyof typeof APARTMENT_ACTIONS;

const isBoard = (a: BuildingAccess) =>
  a.roles.includes("chairman") || a.roles.includes("board_member");

/** Permissions of a membership: owners have all except voting (representative only). */
function memberHas(
  access: BuildingAccess,
  m: Membership,
  permission: MemberPermission,
): boolean {
  if (m.relation === "owner") {
    return permission === "votes.cast" ? m.isVotingRepresentative : true;
  }
  return (
    m.permissions.includes(permission) ||
    access.residentDefaults.includes(permission)
  );
}

export function can(
  access: BuildingAccess,
  action: BuildingAction | ApartmentAction,
  apartmentId?: string,
): boolean {
  if (action in APARTMENT_ACTIONS) {
    const permission = APARTMENT_ACTIONS[action as ApartmentAction];
    const membership = access.memberships.find(
      (m) => m.apartmentId === apartmentId,
    );
    if (membership && memberHas(access, membership, permission)) return true;
    // The board submits readings, reports faults (e.g. taken by phone) and
    // manages members of every apartment, but does not vote for others
    return (
      isBoard(access) && action !== "votes.cast" && apartmentId !== undefined
    );
  }

  const rule = BUILDING_ACTIONS[action as BuildingAction];
  switch (rule) {
    case "admin":
      return access.isSystemAdmin;
    case "chairman":
      return access.isSystemAdmin || access.roles.includes("chairman");
    case "board":
      return isBoard(access);
    case "accounting":
      return isBoard(access) || access.roles.includes("accountant");
    case "member":
      return isBoard(access) || access.memberships.length > 0;
    default:
      // A member permission somewhere in the building (or the board)
      return (
        isBoard(access) ||
        access.memberships.some((m) => memberHas(access, m, rule))
      );
  }
}

/** What the board may give to residents of any apartment: no vote, no bills. */
const BOARD_GRANTABLE: readonly MemberPermission[] = [
  "readings.submit",
  "faults.create",
  "documents.owners",
  "members.invite",
];

/**
 * Permissions the user may give to residents of an apartment: only those
 * they have there themselves (owners: all), and only with `members.invite`.
 * The caller also refuses changing one's own permissions and owners'.
 */
export function grantablePermissions(
  access: BuildingAccess,
  apartmentId: string,
): MemberPermission[] {
  if (!can(access, "members.invite", apartmentId)) return [];
  const membership = access.memberships.find(
    (m) => m.apartmentId === apartmentId,
  );
  return MEMBER_PERMISSIONS.filter(
    (p) =>
      (membership && memberHas(access, membership, p)) ||
      (isBoard(access) && BOARD_GRANTABLE.includes(p)),
  );
}

/** Message key of a permission ("readings.submit" → "readings_submit"):
 *  next-intl reads "." in a key as nesting. */
export const permissionKey = <P extends MemberPermission>(p: P) =>
  p.replace(".", "_") as P extends `${infer A}.${infer B}`
    ? `${A}_${B}`
    : never;
