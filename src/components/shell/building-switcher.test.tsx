import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/intl";
import { BuildingSwitcher } from "./building-switcher";

const action = vi.hoisted(() => ({ selectBuilding: vi.fn() }));
vi.mock("@/server/actions/building", () => action);

const buildings = [
  { id: "a", kuName: "KÜ A", address: "Näidise tn 1" },
  { id: "b", kuName: "KÜ B", address: "Pargi 2" },
];

describe("BuildingSwitcher", () => {
  it("shows the current building and switches to another", async () => {
    renderWithIntl(<BuildingSwitcher buildings={buildings} currentId="a" />);
    const trigger = screen.getByRole("button", { name: /Näidise tn 1/ });

    await userEvent.click(trigger);
    await userEvent.click(
      await screen.findByRole("option", { name: "Pargi 2" }),
    );

    expect(action.selectBuilding).toHaveBeenCalledWith("b");
  });
});
