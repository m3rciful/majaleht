import { describe, expect, it } from "vitest";
import { canManageMember, nextMemberPermissions } from "./members";
import type { BuildingAccess } from "./permissions";

const APT = "apt";
const base: BuildingAccess = {
  isSystemAdmin: false,
  roles: [],
  memberships: [],
  residentDefaults: ["readings.submit", "faults.create"],
};
const owner: BuildingAccess = {
  ...base,
  memberships: [
    {
      apartmentId: APT,
      relation: "owner",
      isVotingRepresentative: false,
      permissions: [],
    },
  ],
};
const board: BuildingAccess = { ...base, roles: ["board_member"] };
const resident = { userId: "u-res", relation: "resident" as const };

describe("canManageMember", () => {
  it("residents only, never oneself, with members.invite", () => {
    expect(canManageMember(owner, "u-owner", APT, resident)).toBe(true);
    expect(canManageMember(board, "u-board", APT, resident)).toBe(true);
    expect(
      canManageMember(owner, "u-owner", APT, {
        userId: "u-2",
        relation: "owner",
      }),
    ).toBe(false);
    expect(canManageMember(owner, "u-res", APT, resident)).toBe(false);
    expect(canManageMember(base, "u-x", APT, resident)).toBe(false);
    expect(canManageMember(owner, "u-owner", "other", resident)).toBe(false);
  });
});

describe("nextMemberPermissions", () => {
  it("changes what the user may give, keeps the rest", () => {
    // The owner (not the representative) cannot give or take the vote
    expect(
      nextMemberPermissions(
        owner,
        APT,
        ["votes.cast", "billing.view"],
        ["members.invite", "readings.submit"],
      ),
    ).toEqual(["votes.cast", "members.invite"]);
  });

  it("the board cannot give bills", () => {
    expect(
      nextMemberPermissions(
        board,
        APT,
        [],
        ["billing.view", "documents.owners"],
      ),
    ).toEqual(["documents.owners"]);
  });
});
