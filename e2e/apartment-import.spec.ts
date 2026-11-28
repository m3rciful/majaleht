import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { resetPilotApartment } from "./helpers/db";

// Projects run in parallel: each imports into its own apartment
const APARTMENT: Record<string, string> = {
  mobile: "56",
  iphone: "57",
  desktop: "58",
};

const upload = (page: Page, name: string, text: string) =>
  page.getByLabel("File", { exact: true }).setInputFiles({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(text),
  });

test.describe("apartment import", () => {
  // Only the test that changes the apartment resets it: with fullyParallel
  // the other tests of this file run at the same time, and their hooks
  // would reset the apartment in the middle of it
  test.describe("saving", () => {
    let number = "";
    test.beforeEach(async ({}, testInfo) => {
      number = APARTMENT[testInfo.project.name] ?? "55";
      await resetPilotApartment(number);
    });
    test.afterEach(async () => {
      await resetPilotApartment(number);
    });

    test("the chairman checks a file, fixes it and saves", async ({ page }) => {
      await page.goto("/en/building");
      await page.getByRole("link", { name: "Import areas and shares" }).click();
      await expect(
        page.getByRole("heading", {
          name: "Import areas and shares",
          level: 1,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Download the current data as CSV" }),
      ).toHaveAttribute("download", "apartments.csv");
      await page.waitForLoadState("networkidle"); // hydrated before clicking
      await expectNoA11yViolations(page);

      await page.getByRole("button", { name: "Check the file" }).click();
      await expect(page.getByText("Choose a file.")).toBeVisible();

      // An unknown apartment: nothing can be saved
      await upload(
        page,
        "broken.csv",
        `Korter;Toad;Pindala, m²;Kaasomandi osa\n${number};2;54,3;543/40000\n999;1;;\n`,
      );
      await page.getByRole("button", { name: "Check the file" }).click();
      await expect(
        page.getByRole("region", { name: "Preview" }).getByRole("alert"),
      ).toContainText("Line 3: there is no such apartment in this building");
      await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);

      await upload(
        page,
        "fixed.csv",
        `Korter;Toad;Pindala, m²;Kaasomandi osa\n${number};2;54,3;543/40000\n`,
      );
      await page.getByRole("button", { name: "Check the file" }).click();
      await expect(page.getByText("1 apartment will change.")).toBeVisible();
      const change = page
        .getByRole("listitem")
        .filter({ hasText: `Apartment ${number}` });
      await expect(change).toContainText("Area: — → 54.3 m²");
      await expect(change).toContainText("Share: — → 543/40000");
      await expectNoA11yViolations(page);

      await page.getByRole("button", { name: "Save 1 apartment" }).click();
      await expect(page.getByText("1 apartment updated.")).toBeVisible();

      await page.getByRole("link", { name: "All apartments" }).click();
      const row = page.getByRole("link", {
        name: new RegExp(`^Apartment ${number}\\b`),
      });
      await expect(row).toContainText("2 rooms");
      await expect(row).toContainText("54.3 m²");
    });
  });

  test("an Excel file is read too", async ({ page }) => {
    await page.goto("/en/building/import");
    await page.waitForLoadState("networkidle");
    await page
      .getByLabel("File", { exact: true })
      .setInputFiles("e2e/fixtures/apartments.xlsx");
    await page.getByRole("button", { name: "Check the file" }).click();
    // Preview only: apartments 1 and 2 of the seed are not saved
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Apartment 1" })
        .filter({ hasText: "Area: — → 54.3 m²" }),
    ).toBeVisible();
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("the page does not exist", async ({ page }) => {
      await page.goto("/en/building/import");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    });
  });
});
