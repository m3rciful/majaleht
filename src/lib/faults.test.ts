import { describe, expect, it } from "vitest";
import {
  canSeeFault,
  detectPhotoType,
  faultSchema,
  isFaultParticipant,
  reportableApartments,
  statusChangeSchema,
} from "./faults";
import type { BuildingAccess } from "./permissions";

const OWN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const none: BuildingAccess = {
  isSystemAdmin: false,
  roles: [],
  memberships: [],
  residentDefaults: ["readings.submit", "faults.create"],
};
const resident: BuildingAccess = {
  ...none,
  memberships: [
    {
      apartmentId: OWN,
      relation: "resident",
      isVotingRepresentative: false,
      permissions: [],
    },
  ],
};
const board: BuildingAccess = { ...none, roles: ["board_member"] };

describe("who sees and comments", () => {
  const common = { apartmentId: null, reporterId: "someone" };
  const own = { apartmentId: OWN, reporterId: "someone" };
  const other = { apartmentId: OTHER, reporterId: "someone" };

  it("everybody in the building sees common areas; only participants comment", () => {
    expect(canSeeFault(resident, "me", common)).toBe(true);
    expect(isFaultParticipant(resident, "me", common)).toBe(false);
    expect(isFaultParticipant(resident, "someone", common)).toBe(true);
    // Not in the building (e.g. an accountant without an apartment)
    expect(canSeeFault(none, "me", common)).toBe(false);
  });

  it("an apartment's report: its people, the reporter and the board", () => {
    expect(canSeeFault(resident, "me", own)).toBe(true);
    expect(isFaultParticipant(resident, "me", own)).toBe(true);
    expect(canSeeFault(resident, "me", other)).toBe(false);
    // Moved out since: still sees what they reported
    expect(canSeeFault(none, "someone", other)).toBe(true);
    expect(isFaultParticipant(board, "me", other)).toBe(true);
  });

  it("reports for own apartments; the board for all", () => {
    const apartments = [{ id: OWN }, { id: OTHER }];
    expect(reportableApartments(resident, apartments)).toEqual([{ id: OWN }]);
    expect(reportableApartments(board, apartments)).toEqual(apartments);
    const strict = { ...resident, residentDefaults: [] };
    expect(reportableApartments(strict, apartments)).toEqual([]);
  });
});

describe("forms", () => {
  it("parses a report", () => {
    expect(
      faultSchema.parse({
        title: " Leak ",
        description: "Water from the ceiling",
        category: "plumbing",
        apartmentId: "",
        locationNote: " ",
      }),
    ).toEqual({
      title: "Leak",
      description: "Water from the ceiling",
      category: "plumbing",
      apartmentId: null,
      locationNote: null,
    });
  });

  it("reports wrong fields", () => {
    const result = faultSchema.safeParse({
      title: "",
      description: "x".repeat(2001),
      category: "",
      apartmentId: "12",
      locationNote: "",
    });
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ["title", "required"],
      ["description", "tooLong"],
      ["category", "required"],
      ["apartmentId", "invalid"],
    ]);
  });

  it("a status with an optional note", () => {
    expect(statusChangeSchema.parse({ status: "resolved", note: "" })).toEqual({
      status: "resolved",
      note: null,
    });
    expect(statusChangeSchema.safeParse({ status: "done" }).success).toBe(
      false,
    );
  });
});

describe("detectPhotoType", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0]);
  it("recognizes photos by their first bytes", () => {
    expect(detectPhotoType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(
      detectPhotoType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBe("png");
    expect(
      detectPhotoType(
        bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50),
      ),
    ).toBe("webp");
  });

  it("refuses other files", () => {
    expect(detectPhotoType(new TextEncoder().encode("<svg/>"))).toBeNull();
    expect(detectPhotoType(bytes(0x47, 0x49, 0x46, 0x38))).toBeNull(); // GIF
    expect(detectPhotoType(new Uint8Array())).toBeNull();
  });
});
