import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { deleteBuildingsByAddress } from "./helpers/db";
import { REGISTRY_STUB_COOKIE } from "../src/lib/registry/stub";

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
    await page.getByRole("link", { name: "System" }).click();
    await page.getByRole("link", { name: "Add a building" }).click();
    await expect(
      page.getByRole("heading", { name: "New building" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle"); // hydrated before typing

    // Step 1: errors only after trying to continue
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Fix the marked fields.")).toBeVisible();
    await page.getByLabel("Name of the KÜ").fill("E2E KÜ");
    await page.getByLabel("Address", { exact: true }).fill(address);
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
    // Without the registry the facade has no room colours
    await expect(page.getByText("Rooms, from Ehitisregister")).toHaveCount(0);
    await expect(page.getByText(/Expected apartments: 41/)).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByText("I am the chairman of this building").click();
    await page.getByRole("button", { name: "Create building" }).click();

    // The new building is the current one
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByRole("banner")).toContainText(address);
  });
});

test.describe("building wizard: find in the registries", () => {
  test.use({ storageState: storageStateFor("admin") });

  let address = "";
  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    address = `E2E registry ${testInfo.project.name} ${Date.now()}`;
    // The dev server asks the registry stub (e2e/registry-stub.ts)
    await page
      .context()
      .addCookies([
        { name: REGISTRY_STUB_COOKIE, value: "1", url: baseURL ?? "" },
      ]);
    await page.goto("/en/admin/buildings/new");
    await page.waitForLoadState("networkidle"); // hydrated before typing
  });
  test.afterEach(async () => {
    await deleteBuildingsByAddress(address);
  });

  test("fills every step from Ehitisregister and Äriregister", async ({
    page,
  }) => {
    await page.getByLabel("Address of the building").fill("Ahtme mnt 35");
    await page
      .getByText("Ahtme mnt 35, Kohtla-Järve linn · EHR 102011470")
      .click();

    await expect(page.getByText("Elamu 65krt")).toBeVisible();
    await expect(page.getByText("65 apartments in 5 staircases")).toBeVisible();
    await expect(page.getByText("Floors", { exact: true })).toBeVisible();
    await expect(
      page.getByText(/The energy label was issued on .*2009/),
    ).toBeVisible();
    // The only KÜ with this address in Kohtla-Järve is preselected
    await expect(
      page.getByRole("radio", {
        name: "Kohtla-Järve linn, Ahtme mnt 35 korteriühistu (80015524)",
      }),
    ).toBeChecked();
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Fill in the wizard" }).click();
    await expect(
      page.getByText("Filled in from the registries."),
    ).toBeVisible();
    await expect(page.getByLabel("Name of the KÜ")).toHaveValue(
      "Kohtla-Järve linn, Ahtme mnt 35 korteriühistu",
    );
    await expect(page.getByLabel(/Registry code/)).toHaveValue("80015524");
    await expect(page.getByLabel("Year built (optional)")).toHaveValue("1986");
    await expect(page.getByRole("radio", { name: "Central" })).toBeChecked();
    // A unique address, so the test can remove its building
    await page.getByLabel("Address", { exact: true }).fill(address);

    const next = page.getByRole("button", { name: "Next", exact: true });
    await next.click();
    await expect(page.getByRole("group", { name: "Section B" })).toBeVisible();
    // Section types, not staircases: A B A B A
    await expect(page.getByRole("group", { name: "Section A" })).toContainText(
      "Staircases 1, 3, and 5",
    );
    await expect(page.getByRole("group", { name: "Section B" })).toContainText(
      "Staircases 2 and 4",
    );
    await next.click();
    await expect(
      page.getByRole("group", { name: "Staircase 5" }),
    ).toBeVisible();
    await next.click();
    await expect(page.getByLabel(/Known number of apartments/)).toHaveValue(
      "65",
    );
    await next.click();

    await expect(page.getByText("65 apartments in 5 staircases")).toBeVisible();
    await expect(page.getByText("Staircase 2: apartments 16–25")).toBeVisible();
    // Rooms from Ehitisregister, every apartment matched
    await expect(page.getByText("Rooms, from Ehitisregister")).toBeVisible();
    for (const text of [
      "1 room: 10",
      "2 rooms: 25",
      "3 rooms: 20",
      "4 or more rooms: 10",
    ]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(page.getByText(/No data in the registry/)).toHaveCount(0);
    await expectNoA11yViolations(page);
    await expect(page.getByText(/Expected apartments/)).toHaveCount(0);
    await page.getByText("I am the chairman of this building").click();
    await page.getByRole("button", { name: "Create building" }).click();
    await expect(page).toHaveURL(/\/en$/);

    // Exact rooms and areas from Ehitisregister
    await page.goto("/en/building");
    const row = (number: string) =>
      page.getByRole("link", { name: new RegExp(`^Apartment ${number}\\b`) });
    await expect(row("1")).toContainText("2 rooms");
    await expect(row("1")).toContainText("48.4 m²");
    await expect(row("16")).toContainText("4 rooms");
    await expect(row("16")).toContainText("75.4 m²");
  });

  test("tells when nothing is found or the registry is down", async ({
    page,
  }) => {
    const search = page.getByLabel("Address of the building");
    await search.fill("Nowhere street 1");
    await expect(
      page.getByText("No buildings found at this address."),
    ).toBeVisible();
    await search.fill("Registry down 1");
    await expect(page.getByText(/The registry did not answer/)).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test("the wizard does not exist for other users", async ({ page }) => {
  // Default session: the seed chairman (not a system admin)
  await page.goto("/en/admin/buildings/new");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});
