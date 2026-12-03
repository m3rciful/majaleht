import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";

test.describe("system page (system admin)", () => {
  test.use({ storageState: storageStateFor("admin") });

  test("lists the buildings and shows the version", async ({ page }) => {
    await page.goto("/en/profile");
    await page.getByRole("link", { name: "System" }).click();
    await expect(page).toHaveURL(/\/en\/admin$/);
    await expect(page.getByRole("heading", { name: "System" })).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Buildings" })
        .getByText("Näidise tn 1, Näidiselinn"),
    ).toBeVisible();
    const about = page.getByRole("region", { name: "About Majaleht" });
    await expect(about.getByText(/^\d+\.\d+\.\d+/)).toBeVisible();
    await expect(about.getByText("AGPL-3.0")).toBeVisible();
    // Downloading needs pg_dump 17, which the CI e2e runners lack: the
    // archive itself is tested in src/server/backup/backup.db.test.ts
    await expect(
      page
        .getByRole("region", { name: "Backup" })
        .getByRole("link", { name: "Download a backup" }),
    ).toHaveAttribute("href", "/api/admin/backup");
    await expect(
      about.getByRole("link", { name: "github.com/m3rciful/majaleht" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test("the system page does not exist for the chairman", async ({ page }) => {
  await page.goto("/en/profile");
  await expect(page.getByRole("link", { name: "System" })).toHaveCount(0);
  await page.goto("/en/admin");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  expect((await page.request.get("/api/admin/backup")).status()).toBe(404);
});
