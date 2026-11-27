import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "@/test/intl";
import Home from "./page";

// Example of a `ui` test: render a component and query it like a user would.
describe("Home page", () => {
  it("shows the heading and the MVP modules in English by default", () => {
    renderWithIntl(<Home />);
    expect(
      screen.getByRole("heading", { level: 1, name: "KÜ portal" }),
    ).toBeInTheDocument();
    for (const name of [
      "Announcements",
      "Meter readings",
      "Fault reports",
      "Documents",
    ]) {
      expect(screen.getByText(name)).toBeVisible();
    }
  });

  it("is translated to Estonian and Russian", () => {
    const { unmount } = renderWithIntl(<Home />, "et");
    expect(screen.getByText("Näidud")).toBeVisible();
    unmount();

    renderWithIntl(<Home />, "ru");
    expect(screen.getByText("Показания")).toBeVisible();
  });
});
