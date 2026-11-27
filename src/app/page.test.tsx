import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

// Example of a `ui` test: render a component and query it like a user would.
describe("Home page", () => {
  it("shows the heading and the MVP modules", () => {
    render(<Home />);
    expect(
      screen.getByRole("heading", { level: 1, name: "KÜ portaal" }),
    ).toBeInTheDocument();
    for (const name of ["Teated", "Näidud", "Rikketeated", "Dokumendid"]) {
      expect(screen.getByText(name)).toBeVisible();
    }
  });
});
