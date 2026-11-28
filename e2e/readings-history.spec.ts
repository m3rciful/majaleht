import { expect, test } from "@playwright/test";
import { buildingToday } from "../src/lib/dates";
import { periodOf, shiftPeriod } from "../src/lib/readings";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import {
  deletePilotReadings,
  pilotApartmentId,
  setPilotReadings,
} from "./helpers/db";

const month = periodOf(buildingToday());

test.describe("readings history, import and export", () => {
  test("the chairman imports old readings and sees them in the history", async ({
    page,
  }, testInfo) => {
    // Projects run in parallel: each its own month long ago
    const period =
      { mobile: "2020-01", iphone: "2020-02", desktop: "2020-03" }[
        testInfo.project.name
      ] ?? "2020-04";
    await deletePilotReadings("8", period);
    try {
      await page.goto("/en/readings/overview");
      await page.getByRole("link", { name: "Import old readings" }).click();
      await expect(
        page.getByRole("heading", { name: "Import readings" }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expectNoA11yViolations(page);

      const csv = [
        "Korter;Kuu;Külm vesi;Soe vesi;Gaas",
        `8;${period};12,5;7;`,
        `999;${period};1;;`,
      ].join("\n");
      const upload = (text: string) =>
        page.getByLabel("File", { exact: true }).setInputFiles({
          name: "readings.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(text),
        });

      await upload(csv);
      await page.getByRole("button", { name: "Check the file" }).click();
      await expect(
        page.getByText("Line 3: there is no such apartment in this building"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Save \d+ month/ }),
      ).toHaveCount(0);
      await expectNoA11yViolations(page);

      await upload(csv.split("\n").slice(0, 2).join("\n"));
      await page.getByRole("button", { name: "Check the file" }).click();
      await expect(page.getByText("Cold water: — → 12.5")).toBeVisible();
      await page.getByRole("button", { name: "Save 1 month" }).click();
      await expect(page.getByRole("status")).toHaveText("1 month saved.");

      await page.goto(`/en/readings/history/${await pilotApartmentId("8")}`);
      await expect(
        page.getByRole("heading", { name: "Readings history, apartment 8" }),
      ).toBeVisible();
      const row = page.getByRole("row", {
        name: new RegExp(
          new Date(`${period}-15`).toLocaleString("en", {
            month: "long",
            year: "numeric",
          }),
        ),
      });
      await expect(row).toContainText("12.5");
      await expect(row).toContainText("Imported");
      await expectNoA11yViolations(page);
    } finally {
      await deletePilotReadings("8", period);
    }
  });

  test("the chairman downloads a month as CSV", async ({ page }) => {
    await page.goto(`/en/readings/overview?period=${month}`);
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: /as CSV$/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`readings-${month}.csv`);
    const response = await page.request.get(
      `/en/readings/export?period=${month}`,
    );
    expect(response.headers()["content-type"]).toContain("text/csv");
    const text = await response.text();
    expect(text).toMatch(
      /^﻿apartment,staircase,vacant,period,reading_date,channel,cold_water,/,
    );
    // 65 apartments and the header
    expect(text.trim().split("\r\n")).toHaveLength(66);
  });

  test.describe("as a resident of apartment 3", () => {
    test.use({ storageState: storageStateFor("resident") });
    const old = shiftPeriod(month, -14);

    test.beforeEach(async () => {
      await setPilotReadings("3", old, { cold_water: 42, gas: 7 });
    });
    test.afterEach(async () => {
      await deletePilotReadings("3", old);
    });

    test("sees the history, not the import or the export", async ({ page }) => {
      await page.goto("/en/readings");
      await page
        .getByRole("link", { name: "All readings of the apartment" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Readings history, apartment 3" }),
      ).toBeVisible();
      await expect(page.getByRole("table")).toContainText("42");
      await expectNoA11yViolations(page);

      await page.goto("/en/readings/import");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
      const response = await page.request.get("/en/readings/export");
      expect(response.status()).toBe(404);
    });
  });
});
