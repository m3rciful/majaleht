import { expect, test } from "@playwright/test";
import { buildingToday } from "../src/lib/dates";
import { periodOf, residentWindow, shiftPeriod } from "../src/lib/readings";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { deletePilotReadings, setPilotReadings } from "./helpers/db";

// The pilot building's deadline is the 28th (seed rules)
const today = buildingToday();
const month = periodOf(today);
const isOpen = residentWindow(today, 28).open;

test.describe("readings", () => {
  test.describe("as a resident of apartment 3", () => {
    test.use({ storageState: storageStateFor("resident") });

    test("submits this month's readings with checks", async ({
      page,
    }, testInfo) => {
      // One apartment for all projects: one project submits
      test.skip(testInfo.project.name !== "desktop");
      test.skip(!isOpen, "after the deadline the month is closed");
      await setPilotReadings("3", shiftPeriod(month, -2), {
        cold_water: 95,
        hot_water: 48,
        gas: 190,
      });
      await setPilotReadings("3", shiftPeriod(month, -1), {
        cold_water: 100,
        hot_water: 50,
        gas: 200,
      });
      await deletePilotReadings("3", month);
      try {
        await page.goto("/en/readings");
        await expect(
          page.getByRole("heading", { name: "Apartment 3" }),
        ).toBeVisible();
        await expect(page.getByText(/^Submit the readings for/)).toBeVisible();
        await expect(page.getByText("Not submitted yet.")).toBeVisible();
        await page.waitForLoadState("networkidle"); // hydrated before typing
        const cold = page.getByLabel("Cold water (bathroom)");
        await expect(page.getByText(/^Previous: 100 \(/).first()).toBeVisible();
        await expectNoA11yViolations(page);

        // Less than before: refused
        await cold.fill("99");
        await page.getByRole("button", { name: "Submit" }).click();
        await expect(
          page.getByText("Less than the previous reading (100)."),
        ).toBeVisible();
        await expectNoA11yViolations(page);

        // Gas: 50 this month after 10 last month → asks first
        await cold.fill("104,5");
        await page.getByLabel("Hot water (bathroom)").fill("52");
        await page.getByLabel("Gas (kitchen)").fill("250");
        await page.getByRole("button", { name: "Submit" }).click();
        await expect(
          page.getByText("Usage 50 is much more than last month (10)."),
        ).toBeVisible();
        await expectNoA11yViolations(page);
        await page.getByRole("button", { name: "Save anyway" }).click();
        await expect(page.getByRole("status")).toHaveText("Saved. Thank you!");

        await page.reload();
        await expect(page.getByText(/^Submitted on /)).toBeVisible();
        await expect(cold).toHaveValue("104.5");
        await expect(
          page.getByRole("button", { name: "Save changes" }),
        ).toBeVisible();
      } finally {
        await deletePilotReadings("3", month);
      }
    });

    test("sees the readings page, not the board's", async ({ page }) => {
      await page.goto("/en/readings");
      await expect(
        page.getByRole("heading", { name: "Apartment 3" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Readings by apartment" }),
      ).toHaveCount(0);
      await expectNoA11yViolations(page);

      await page.goto("/en/readings/overview");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    });
  });

  test("the chairman types in a paper form", async ({ page }, testInfo) => {
    // Projects run in parallel: each its own apartment
    const number =
      { mobile: "5", iphone: "6", desktop: "8" }[testInfo.project.name] ?? "9";
    await setPilotReadings(number, shiftPeriod(month, -1), {
      cold_water: 10,
      hot_water: 5,
      gas: 20,
    });
    await deletePilotReadings(number, month);
    try {
      await page.goto("/en/readings");
      await page.getByRole("link", { name: "Readings by apartment" }).click();
      await expect(
        page.getByRole("heading", { name: "Readings by apartment" }),
      ).toBeVisible();
      await expect(
        page.getByText(/apartments have submitted for/),
      ).toBeVisible();
      const card = page.getByRole("link", {
        name: new RegExp(`^Apartment ${number} `),
      });
      await expect(card).toContainText("Not submitted");
      await expectNoA11yViolations(page);

      await card.click();
      await expect(
        page.getByRole("heading", {
          name: new RegExp(`^Apartment ${number}, `),
        }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expectNoA11yViolations(page);

      // A typo on the form: below the previous value, allowed after asking
      await page.getByLabel("Cold water (bathroom)").fill("9");
      await page.getByLabel("Hot water (bathroom)").fill("6");
      await page.getByLabel("Date on the form").fill(`${month}-01`);
      await page.getByRole("button", { name: "Submit" }).click();
      await expect(
        page.getByText("Less than the previous reading (10)."),
      ).toBeVisible();
      await page.getByRole("button", { name: "Save anyway" }).click();
      await expect(page.getByRole("status")).toHaveText("Saved. Thank you!");

      await page.getByRole("link", { name: "Readings by apartment" }).click();
      await expect(
        page.getByRole("link", { name: new RegExp(`^Apartment ${number} `) }),
      ).toContainText("Paper form");
    } finally {
      await deletePilotReadings(number, month);
    }
  });
});
