import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { getPilotRules, setPilotRules } from "./helpers/db";

test.describe("building rules", () => {
  test("the chairman opens the rules; invalid values are not saved", async ({
    page,
  }) => {
    await page.goto("/en/building");
    await page.getByRole("link", { name: "Building rules" }).click();
    await expect(
      page.getByRole("heading", { name: "Building rules", level: 1 }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle"); // hydrated before typing
    await expect(
      page.getByRole("radio", { name: "One vote per apartment" }),
    ).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: "Submit meter readings" }),
    ).toBeChecked();
    await expectNoA11yViolations(page);

    await page.getByLabel("Deadline: day of the month").fill("40");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Check the value.")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("the chairman changes the deadline and the categories", async ({
    page,
  }, testInfo) => {
    // The rules of the pilot building are shared: one project saves
    test.skip(testInfo.project.name !== "desktop");
    const before = await getPilotRules();
    try {
      await page.goto("/en/building/rules");
      await page.waitForLoadState("networkidle");
      // 31, not earlier: e2e/readings.spec.ts may submit at the same time
      await page.getByLabel("Deadline: day of the month").fill("31");
      await page.getByText("Cleaning", { exact: true }).click(); // the label
      await page.getByLabel("New category").fill("Parking");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Remove: Parking" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("status")).toHaveText("Saved.");

      await page.reload();
      await expect(page.getByLabel("Deadline: day of the month")).toHaveValue(
        "31",
      );
      await expect(
        page.getByRole("checkbox", { name: "Cleaning" }),
      ).not.toBeChecked();
      await expect(
        page.getByRole("list", { name: "Your own categories" }),
      ).toContainText("Parking");
    } finally {
      await setPilotRules(before);
    }
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("the page does not exist", async ({ page }) => {
      await page.goto("/en/building/rules");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    });
  });
});
