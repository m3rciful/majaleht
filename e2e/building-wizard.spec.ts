import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { deleteBuildingsByAddress } from "./helpers/db";

test.describe("building wizard (system admin)", () => {
  test.use({ storageState: storageStateFor("admin") });

  // Unique per project and run; removed afterwards
  let address = "";
  test.beforeEach(({}, testInfo) => {
    address = `E2E ${testInfo.project.name} ${Date.now()}`;
  });
  test.afterEach(async () => {
    await deleteBuildingsByAddress(address);
  });

  test("creates a building with three staircases", async ({ page }) => {
    await page.goto("/en/profile");
    await page.getByRole("link", { name: "Add a building" }).click();
    await expect(
      page.getByRole("heading", { name: "New building" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle"); // hydrated before typing

    // Step 1: errors only after trying to continue
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Fix the marked fields.")).toBeVisible();
    await page.getByLabel("Name of the KÜ").fill("E2E KÜ");
    await page.getByLabel("Address").fill(address);
    await expectNoA11yViolations(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 2: section A (5 × 3) exists, add B (5 × 2)
    await expect(
      page.getByRole("heading", { name: "Section types" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add a section type" }).click();
    await expect(page.getByRole("group", { name: "Section B" })).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 3: staircases A, B, A
    await expect(
      page.getByRole("heading", { name: "Staircases" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add a staircase" }).click();
    const second = page.getByRole("group", { name: "Staircase 2" });
    await second.getByRole("button", { name: /Section type/ }).click();
    await page.getByRole("option", { name: /Section B/ }).click();
    await page.getByRole("button", { name: "Add a staircase" }).click();
    const third = page.getByRole("group", { name: "Staircase 3" });
    await third.getByRole("button", { name: /Section type/ }).click();
    await page.getByRole("option", { name: /Section A/ }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 4: defaults (continuous from 1, water and gas meters)
    await expect(
      page.getByRole("heading", { name: "Numbers and meters" }),
    ).toBeVisible();
    await page.getByLabel(/Known number of apartments/).fill("41");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 5: 15 + 10 + 15 apartments, numbering 1–15, 16–25, 26–40
    await expect(page.getByText("40 apartments in 3 staircases")).toBeVisible();
    await expect(page.getByText("Staircase 2: apartments 16–25")).toBeVisible();
    await expect(page.getByText(/Expected apartments: 41/)).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByText("I am the chairman of this building").click();
    await page.getByRole("button", { name: "Create building" }).click();

    // The new building is the current one
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByRole("banner")).toContainText(address);
  });
});

test("the wizard does not exist for other users", async ({ page }) => {
  // Default session: the seed chairman (not a system admin)
  await page.goto("/en/admin/buildings/new");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});
