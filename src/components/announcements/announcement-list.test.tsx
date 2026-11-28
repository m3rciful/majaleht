import { screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Announcement } from "@/server/announcements";
import { renderWithIntl } from "@/test/intl";
import { AnnouncementList } from "./announcement-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: ComponentProps<"a"> & { href: string }) => (
    <a href={href} {...props} />
  ),
}));

const announcement = (overrides: Partial<Announcement> = {}): Announcement => ({
  id: crypto.randomUUID(),
  title: "Water off",
  body: "Hot water is off on **Monday**.",
  isPinned: false,
  visibleUntil: null,
  publishedAt: new Date("2026-11-20T10:00:00Z"),
  staircaseId: null,
  staircaseNumber: null,
  authorName: "Mari Maasikas",
  isExpired: false,
  ...overrides,
});

describe("AnnouncementList", () => {
  it("says so when there are none", () => {
    renderWithIntl(<AnnouncementList announcements={[]} />);
    expect(screen.getByText(/No announcements yet/)).toBeVisible();
  });

  it("shows title, date, author and the Markdown text", () => {
    const a = announcement();
    renderWithIntl(<AnnouncementList announcements={[a]} />);
    const card = screen.getByRole("article", { name: "Water off" });
    expect(
      within(card).getByRole("link", { name: "Water off" }),
    ).toHaveAttribute("href", `/announcements/${a.id}`);
    expect(card).toHaveTextContent("November 20, 2026 · Mari Maasikas");
    expect(within(card).getByText("Monday").tagName).toBe("STRONG");
  });

  it("marks pinned, staircase, end date and expired ones", () => {
    renderWithIntl(
      <AnnouncementList
        announcements={[
          announcement({
            title: "Pinned",
            isPinned: true,
            staircaseNumber: 2,
            visibleUntil: "2026-12-05",
          }),
          announcement({
            title: "Old",
            visibleUntil: "2026-11-01",
            isExpired: true,
          }),
        ]}
      />,
    );
    const pinned = screen.getByRole("article", { name: "Pinned" });
    expect(pinned).toHaveTextContent("Staircase 2");
    expect(pinned).toHaveTextContent("Shown until December 5, 2026");
    expect(within(pinned).getAllByText("Pinned")).toHaveLength(2); // title + chip
    expect(screen.getByRole("article", { name: "Old" })).toHaveTextContent(
      "Expired",
    );
  });

  it("does not render raw HTML or images, keeps safe links", () => {
    renderWithIntl(
      <AnnouncementList
        announcements={[
          announcement({
            body: "<b>bold</b> ![x](https://tracker.example/p.png) [site](https://example.org) [bad](javascript:alert(1))",
          }),
        ]}
      />,
    );
    const card = screen.getByRole("article");
    expect(card.querySelector("b, img")).toBeNull();
    expect(within(card).getByRole("link", { name: "site" })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(
      within(card).queryByRole("link", { name: "bad" })?.getAttribute("href") ??
        "",
    ).not.toMatch(/javascript/);
  });

  it("is translated", () => {
    renderWithIntl(
      <AnnouncementList
        announcements={[announcement({ staircaseNumber: 3, isPinned: true })]}
      />,
      "ru",
    );
    expect(screen.getByText("Подъезд 3")).toBeVisible();
    expect(screen.getByText("Закреплено")).toBeVisible();
  });
});
