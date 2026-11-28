import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { resetPilotApartment } from "./helpers/db";

// Projects run in parallel: each edits its own apartment of the pilot
const APARTMENT: Record<string, string> = {
  mobile: "61",
  iphone: "62",
  desktop: "63",
};

test.describe("apartments of the building", () => {
  // Only the test that changes the apartment resets it: with fullyParallel
  // the other tests of this file run at the same time, and their hooks
  // would reset the apartment in the middle of it
  test.describe("editing", () => {
    let number = "";
    test.beforeEach(async ({}, testInfo) => {
      number = APARTMENT[testInfo.project.name] ?? "64";
      await resetPilotApartment(number);
    });
    test.afterEach(async () => {
      await resetPilotApartment(number);
    });

    test("the chairman edits an apartment", async ({ page }) => {
      await page.goto("/en/profile");
      await page.getByRole("link", { name: "Apartments" }).click();
      await expect(page).toHaveURL(/\/en\/building$/);
      await expect(
        page.getByText(
          "Näidise tn 1, Näidiselinn: 5 staircases, 65 apartments.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Staircase 5" }),
      ).toBeVisible();
      await expectNoA11yViolations(page);

      await page
        .getByRole("link", { name: new RegExp(`^Apartment ${number}\\b`) })
        .click();
      await expect(
        page.getByRole("heading", { name: `Apartment ${number}`, level: 1 }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle"); // hydrated before typing
      await expectNoA11yViolations(page);

      // A share needs both parts
      await page.getByLabel("Rooms").fill("2");
      await page.getByLabel("Area, m²").fill("54,3");
      await page.getByLabel("Share: numerator").fill("543");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(
        page.getByText("Enter both parts of the share."),
      ).toBeVisible();

      await page.getByLabel("Share: denominator").fill("40000");
      await page.getByText("Vacant (nobody lives there)").click(); // the label
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("status")).toHaveText("Saved.");

      await page.getByRole("link", { name: "All apartments" }).click();
      const row = page.getByRole("link", {
        name: new RegExp(`^Apartment ${number}\\b`),
      });
      await expect(row).toContainText("2 rooms");
      await expect(row).toContainText("54.3 m²");
      await expect(row).toContainText("Vacant");
    });
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("the page does not exist", async ({ page }) => {
      await page.goto("/en/building");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
      await page.goto("/en/profile");
      await expect(page.getByRole("link", { name: "Apartments" })).toHaveCount(
        0,
      );
    });
  });
});
