import { describe, expect, it } from "vitest";
import {
  BODY_MAX,
  TITLE_MAX,
  announcementSchema,
  isExpired,
} from "./announcements";
import { buildingToday } from "./dates";

const TODAY = "2026-11-28";
const schema = announcementSchema(TODAY);

const input = {
  title: "  Water off  ",
  body: "On **Monday**.\n",
  staircaseId: "",
  isPinned: false,
  visibleUntil: "",
};

const issue = (data: unknown) => {
  const result = schema.safeParse(data);
  return result.success
    ? null
    : result.error.issues.map((i) => [i.path[0], i.message]);
};

describe("announcementSchema", () => {
  it("trims texts; empty staircase and date become null", () => {
    expect(schema.parse(input)).toEqual({
      title: "Water off",
      body: "On **Monday**.",
      staircaseId: null,
      isPinned: false,
      visibleUntil: null,
    });
  });

  it("keeps a staircase and a date from today on", () => {
    const id = crypto.randomUUID();
    expect(
      schema.parse({ ...input, staircaseId: id, visibleUntil: TODAY }),
    ).toMatchObject({ staircaseId: id, visibleUntil: TODAY });
  });

  it("refuses empty and too long texts", () => {
    expect(issue({ ...input, title: "   " })).toEqual([["title", "required"]]);
    expect(issue({ ...input, body: "" })).toEqual([["body", "required"]]);
    expect(issue({ ...input, title: "x".repeat(TITLE_MAX + 1) })).toEqual([
      ["title", "tooLong"],
    ]);
    expect(issue({ ...input, body: "x".repeat(BODY_MAX + 1) })).toEqual([
      ["body", "tooLong"],
    ]);
  });

  it("refuses past, impossible and malformed dates", () => {
    expect(issue({ ...input, visibleUntil: "2026-11-27" })).toEqual([
      ["visibleUntil", "past"],
    ]);
    expect(issue({ ...input, visibleUntil: "2026-02-30" })).toEqual([
      ["visibleUntil", "invalid"],
    ]);
    expect(issue({ ...input, visibleUntil: "28.11.2026" })).toEqual([
      ["visibleUntil", "invalid"],
    ]);
  });

  it("refuses a staircase that is not an id", () => {
    expect(issue({ ...input, staircaseId: "2" })?.[0]?.[0]).toBe("staircaseId");
  });
});

describe("dates", () => {
  it("today is the date in Tallinn, not in UTC", () => {
    // 23:30 UTC on 28 Nov is already 29 Nov in Tallinn (UTC+2)
    expect(buildingToday(new Date("2026-11-28T23:30:00Z"))).toBe("2026-11-29");
    expect(buildingToday(new Date("2026-11-28T12:00:00Z"))).toBe("2026-11-28");
  });

  it("an announcement is shown through its last day", () => {
    expect(isExpired(null, TODAY)).toBe(false);
    expect(isExpired(TODAY, TODAY)).toBe(false);
    expect(isExpired("2026-11-27", TODAY)).toBe(true);
  });
});
