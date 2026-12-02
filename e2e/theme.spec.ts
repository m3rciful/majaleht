import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";

// Colour theme: data-theme on <html>, set before the first paint by the
// inline script in the root layout, chosen in the profile.

const theme = (page: Page) => page.locator("html").getAttribute("data-theme");

test.describe("colour theme", () => {
  test("follows the device by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/en");
    expect(await theme(page)).toBe("dark");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("can be chosen in the profile and is remembered", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/en/profile");
    const group = page.getByRole("radiogroup", { name: "Appearance" });
    await expect(
      group.getByRole("radio", { name: "As on this device" }),
    ).toBeChecked();

    // Click the label: HeroUI draws over the hidden radio input
    await group.getByText("Dark", { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.reload();
    expect(await theme(page)).toBe("dark");
    await expect(group.getByRole("radio", { name: "Dark" })).toBeChecked();

    await group.getByText("As on this device", { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test.describe("dark", () => {
    test.use({ colorScheme: "dark" });

    for (const path of [
      "/en",
      "/en/profile",
      "/en/documents",
      "/en/faults",
      "/en/no-such-page", // 404
    ]) {
      test(`${path} has no accessibility violations`, async ({ page }) => {
        await page.goto(path);
        // .first(): the 404 page has a heading in each language
        await expect(
          page.getByRole("heading", { level: 1 }).first(),
        ).toBeVisible();
        expect(await theme(page)).toBe("dark");
        await expectNoA11yViolations(page);
      });
    }

    test.describe("signed out", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      test("sign-in page has no accessibility violations", async ({ page }) => {
        await page.goto("/en/login");
        // .first(): the 404 page has a heading in each language
        await expect(
          page.getByRole("heading", { level: 1 }).first(),
        ).toBeVisible();
        expect(await theme(page)).toBe("dark");
        await expectNoA11yViolations(page);
      });
    });
  });
});
