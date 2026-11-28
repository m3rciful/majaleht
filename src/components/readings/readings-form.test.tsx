import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MeterWithReadings } from "@/server/readings";
import { renderWithIntl } from "@/test/intl";
import { ReadingsForm } from "./readings-form";

const action = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/server/actions/readings", () => ({
  saveReadingsAction: action.save,
}));

const COLD = "00000000-0000-4000-8000-000000000001";
const GAS = "00000000-0000-4000-8000-000000000002";

const meters: MeterWithReadings[] = [
  {
    id: COLD,
    type: "cold_water",
    location: "bathroom",
    serialNumber: null,
    previous: { value: 100, period: "2026-10" },
    beforePrevious: 95,
    current: null,
  },
  {
    id: GAS,
    type: "gas",
    location: null,
    serialNumber: null,
    previous: null,
    beforePrevious: null,
    current: 12.5,
  },
];

const renderForm = (props: Partial<Parameters<typeof ReadingsForm>[0]> = {}) =>
  renderWithIntl(
    <ReadingsForm
      apartmentId="apartment-1"
      period="2026-11"
      meters={meters}
      submitted={false}
      {...props}
    />,
  );

describe("ReadingsForm", () => {
  beforeEach(() => action.save.mockReset());

  it("names the meters, shows the previous value and the usage", async () => {
    renderForm();
    expect(screen.getByLabelText("Gas")).toHaveValue("12.5");
    expect(screen.getByText("No earlier reading.")).toBeVisible();
    const cold = screen.getByLabelText("Cold water (bathroom)");
    await userEvent.type(cold, "104,5");
    expect(
      screen.getByText("Previous: 100 (October 2026) Usage: 4.5"),
    ).toBeVisible();
    expect(screen.queryByLabelText("Date on the form")).toBeNull();
  });

  it("sends residents' values as the app and shows errors per meter", async () => {
    action.save.mockResolvedValue({
      status: "invalid",
      issues: [{ meterId: COLD, code: "lessThanPrevious", previous: 100 }],
    });
    renderForm();
    await userEvent.type(screen.getByLabelText("Cold water (bathroom)"), "99");
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(action.save).toHaveBeenCalledWith("apartment-1", "2026-11", {
      values: { [COLD]: "99", [GAS]: "12.5" },
      confirm: false,
      channel: "app",
    });
    expect(
      await screen.findByText("Less than the previous reading (100)."),
    ).toBeVisible();
  });

  it("the board: a paper form with its date, saved after a warning", async () => {
    action.save
      .mockResolvedValueOnce({
        status: "confirm",
        warnings: [{ meterId: COLD, code: "highUsage", usage: 30, usual: 5 }],
      })
      .mockResolvedValueOnce({ status: "saved" });
    renderForm({ board: { readingDate: "2026-11-25" }, submitted: true });
    expect(screen.getByLabelText("Date on the form")).toHaveValue("2026-11-25");
    await userEvent.type(screen.getByLabelText("Cold water (bathroom)"), "130");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText("Usage 30 is much more than last month (5)."),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Save anyway" }));
    expect(action.save).toHaveBeenLastCalledWith("apartment-1", "2026-11", {
      values: { [COLD]: "130", [GAS]: "12.5" },
      confirm: true,
      readingDate: "2026-11-25",
      channel: "paper",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Saved. Thank you!",
    );
  });
});
