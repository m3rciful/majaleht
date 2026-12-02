// The permission table of docs/data-model.md ("Права доступа"), row by row.
// When the table changes, change it here first.
import { describe, expect, it } from "vitest";
import {
  can,
  grantablePermissions,
  type ApartmentAction,
  type BuildingAccess,
  type BuildingAction,
} from "./permissions";

const OWN = "apt-own";
const OTHER = "apt-other";

const none: BuildingAccess = {
  isSystemAdmin: false,
  roles: [],
  memberships: [],
  residentDefaults: ["readings.submit", "faults.create"],
};

const personas = {
  resident: {
    ...none,
    memberships: [
      {
        apartmentId: OWN,
        relation: "resident",
        isVotingRepresentative: false,
        permissions: [],
      },
    ],
  },
  /** A resident the owner allowed to invite and to vote. */
  trustedResident: {
    ...none,
    memberships: [
      {
        apartmentId: OWN,
        relation: "resident",
        isVotingRepresentative: false,
        permissions: ["members.invite", "votes.cast", "documents.owners"],
      },
    ],
  },
  owner: {
    ...none,
    memberships: [
      {
        apartmentId: OWN,
        relation: "owner",
        isVotingRepresentative: false,
        permissions: [],
      },
    ],
  },
  representative: {
    ...none,
    memberships: [
      {
        apartmentId: OWN,
        relation: "owner",
        isVotingRepresentative: true,
        permissions: [],
      },
    ],
  },
  board: { ...none, roles: ["board_member"] },
  chairman: { ...none, roles: ["chairman"] },
  accountant: { ...none, roles: ["accountant"] },
  admin: { ...none, isSystemAdmin: true },
  stranger: none,
} satisfies Record<string, BuildingAccess>;

type Persona = keyof typeof personas;
const ALL = Object.keys(personas) as Persona[];

/** Action → personas allowed (everyone else is refused). */
const buildingTable: Record<BuildingAction, Persona[]> = {
  "announcements.read": [
    "resident",
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "faults.read": [
    "resident",
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "documents.read": [
    "resident",
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "documents.readOwners": [
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "faults.create": [
    "resident",
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "announcements.publish": ["board", "chairman"],
  "faults.manage": ["board", "chairman"],
  "documents.manage": ["board", "chairman"],
  "readings.manage": ["board", "chairman"],
  "readings.export": ["board", "chairman", "accountant"],
  "building.manage": ["board", "chairman"],
  "board.manage": ["chairman", "admin"],
  "chairman.assign": ["admin"],
};

/** Apartment action on the user's own apartment → personas allowed. */
const ownApartmentTable: Record<ApartmentAction, Persona[]> = {
  "readings.submit": [
    "resident",
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "faults.createForApartment": [
    "resident",
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  "members.invite": [
    "trustedResident",
    "owner",
    "representative",
    "board",
    "chairman",
  ],
  // One vote per apartment: the representative (or whom they authorized)
  "votes.cast": ["trustedResident", "representative"],
};

describe("can(): building actions", () => {
  for (const [action, allowed] of Object.entries(buildingTable)) {
    it(action, () => {
      for (const persona of ALL) {
        expect(
          can(personas[persona], action as BuildingAction),
          `${persona} → ${action}`,
        ).toBe(allowed.includes(persona));
      }
    });
  }
});

describe("can(): apartment actions on the own apartment", () => {
  for (const [action, allowed] of Object.entries(ownApartmentTable)) {
    it(action, () => {
      for (const persona of ALL) {
        expect(
          can(personas[persona], action as ApartmentAction, OWN),
          `${persona} → ${action}`,
        ).toBe(allowed.includes(persona));
      }
    });
  }
});

describe("can(): other apartments", () => {
  it("members act only in their own apartment", () => {
    for (const persona of ["resident", "owner", "representative"] as const) {
      expect(can(personas[persona], "readings.submit", OTHER)).toBe(false);
      expect(can(personas[persona], "members.invite", OTHER)).toBe(false);
    }
  });

  it("the board submits readings, reports faults and invites in every apartment, but never votes", () => {
    expect(can(personas.board, "readings.submit", OTHER)).toBe(true);
    expect(can(personas.board, "faults.createForApartment", OTHER)).toBe(true);
    expect(can(personas.chairman, "members.invite", OTHER)).toBe(true);
    expect(can(personas.chairman, "votes.cast", OTHER)).toBe(false);
  });

  it("the building rules decide what residents may do by default", () => {
    const strict = { ...personas.resident, residentDefaults: [] };
    expect(can(strict, "readings.submit", OWN)).toBe(false);
    expect(can(strict, "announcements.read")).toBe(true);
  });
});

describe("grantablePermissions(): what one may give to residents", () => {
  const table: Record<Persona, string[]> = {
    resident: [],
    // Only what they have: their defaults and what the owner gave
    trustedResident: [
      "readings.submit",
      "faults.create",
      "documents.owners",
      "members.invite",
      "votes.cast",
    ],
    // The apartment's vote is the representative's to give
    owner: [
      "readings.submit",
      "faults.create",
      "documents.owners",
      "members.invite",
      "billing.view",
    ],
    representative: [
      "readings.submit",
      "faults.create",
      "documents.owners",
      "members.invite",
      "billing.view",
      "votes.cast",
    ],
    // The board helps with access, but never gives a vote or bills
    board: [
      "readings.submit",
      "faults.create",
      "documents.owners",
      "members.invite",
    ],
    chairman: [
      "readings.submit",
      "faults.create",
      "documents.owners",
      "members.invite",
    ],
    accountant: [],
    admin: [],
    stranger: [],
  };
  for (const persona of ALL) {
    it(persona, () => {
      expect(grantablePermissions(personas[persona], OWN)).toEqual(
        table[persona],
      );
    });
  }

  it("members give nothing in other apartments", () => {
    expect(grantablePermissions(personas.owner, OTHER)).toEqual([]);
  });
});
