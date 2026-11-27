import { screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { AppNav } from "./app-nav";

const nav = vi.hoisted(() => ({ pathname: "/" }));

// Locale-aware navigation needs the Next.js router; a plain link is enough here
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...props }: ComponentProps<"a"> & { href: string }) => (
    <a href={href} {...props} />
  ),
  usePathname: () => nav.pathname,
}));

describe("AppNav", () => {
  beforeEach(() => {
    nav.pathname = "/";
  });

  it("links to all modules and the profile", () => {
    renderWithIntl(<AppNav variant="bottom" />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/",
      "/readings",
      "/faults",
      "/documents",
      "/profile",
    ]);
    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toBeInTheDocument();
  });

  it("marks the current section, also on nested pages", () => {
    nav.pathname = "/readings/2026-11";
    renderWithIntl(<AppNav variant="side" />);
    expect(screen.getByRole("link", { name: "Readings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Home is active only on "/" itself
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("uses the UI language", () => {
    renderWithIntl(<AppNav variant="bottom" />, "ru");
    expect(screen.getByRole("link", { name: "Показания" })).toBeVisible();
  });
});
