import { describe, expect, it } from "vitest";
import {
  canRemoveRole,
  invitationPermission,
  inviteOptions,
} from "./invitations";
import type { BuildingAccess } from "./permissions";

const OWN = { id: "apt-own", number: "1" };
const OTHER = { id: "apt-other", number: "2" };
const apartments = [OWN, OTHER];

const none: BuildingAccess = {
  isSystemAdmin: false,
  roles: [],
  memberships: [],
  residentDefaults: ["readings.submit", "faults.create"],
};
const member = (
  relation: "owner" | "resident",
  permissions: BuildingAccess["memberships"][number]["permissions"] = [],
): BuildingAccess => ({
  ...none,
  memberships: [
    {
      apartmentId: OWN.id,
      relation,
      isVotingRepresentative: false,
      permissions,
    },
  ],
});

describe("invitationPermission", () => {
  it("maps each target to the permission of the table", () => {
    expect(
      invitationPermission({ kind: "building_role", role: "chairman" }),
    ).toEqual({ action: "chairman.assign" });
    expect(
      invitationPermission({ kind: "building_role", role: "board_member" }),
    ).toEqual({ action: "board.manage" });
    expect(
      invitationPermission({ kind: "building_role", role: "accountant" }),
    ).toEqual({ action: "building.manage" });
    expect(
      invitationPermission({
        kind: "apartment_member",
        relation: "owner",
        apartmentId: "a",
      }),
    ).toEqual({ action: "building.manage" });
    expect(
      invitationPermission({
        kind: "apartment_member",
        relation: "resident",
        apartmentId: "a",
      }),
    ).toEqual({ action: "members.invite", apartmentId: "a" });
  });
});

describe("inviteOptions", () => {
  it("system admin without a role: the chairman and the board", () => {
    expect(inviteOptions({ ...none, isSystemAdmin: true }, apartments)).toEqual(
      {
        roles: ["chairman", "board_member"],
        ownerApartments: [],
        residentApartments: [],
      },
    );
  });

  it("chairman: the board, the accountant and everyone in every apartment", () => {
    expect(inviteOptions({ ...none, roles: ["chairman"] }, apartments)).toEqual(
      {
        roles: ["board_member", "accountant"],
        ownerApartments: apartments,
        residentApartments: apartments,
      },
    );
  });

  it("board member: not the board itself", () => {
    expect(
      inviteOptions({ ...none, roles: ["board_member"] }, apartments)?.roles,
    ).toEqual(["accountant"]);
  });

  it("owner: residents of the own apartment only", () => {
    expect(inviteOptions(member("owner"), apartments)).toEqual({
      roles: [],
      ownerApartments: [],
      residentApartments: [OWN],
    });
  });

  it("resident: no one, unless the owner allowed it", () => {
    expect(inviteOptions(member("resident"), apartments)).toBeNull();
    expect(
      inviteOptions(member("resident", ["members.invite"]), apartments)
        ?.residentApartments,
    ).toEqual([OWN]);
  });

  it("accountant: no one", () => {
    expect(
      inviteOptions({ ...none, roles: ["accountant"] }, apartments),
    ).toBeNull();
  });
});

describe("canRemoveRole", () => {
  const roles = ["chairman", "board_member", "accountant"] as const;
  const removable = (access: BuildingAccess) =>
    roles.filter((r) => canRemoveRole(access, r));

  it("the chairman and the admin remove board members and the accountant", () => {
    expect(removable({ ...none, roles: ["chairman"] })).toEqual([
      "board_member",
      "accountant",
    ]);
    expect(removable({ ...none, isSystemAdmin: true })).toEqual([
      "board_member",
    ]);
  });

  it("a board member removes only the accountant; others nothing", () => {
    expect(removable({ ...none, roles: ["board_member"] })).toEqual([
      "accountant",
    ]);
    expect(removable({ ...none, roles: ["accountant"] })).toEqual([]);
    expect(removable(member("owner"))).toEqual([]);
  });
});
