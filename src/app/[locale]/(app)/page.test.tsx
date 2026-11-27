import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "@/test/intl";
import Home from "./page";

describe("Home page", () => {
  it("shows the announcements section, empty for now", () => {
    renderWithIntl(<Home />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Announcements" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/No announcements yet/)).toBeVisible();
  });

  it("is translated to Estonian and Russian", () => {
    const { unmount } = renderWithIntl(<Home />, "et");
    expect(screen.getByRole("heading", { name: "Teated" })).toBeVisible();
    unmount();

    renderWithIntl(<Home />, "ru");
    expect(screen.getByRole("heading", { name: "Объявления" })).toBeVisible();
  });
});
