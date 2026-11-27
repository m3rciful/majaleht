import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";

// Signed in, so the redirect ends on the page and not on /login
const storageState = storageStateFor("chairman");

// h1 of the home page (announcements)
const headings = { en: "Announcements", et: "Teated", ru: "Объявления" };

test.describe("languages", () => {
  test("/ redirects to English by default", async ({ browser }) => {
    const context = await browser.newContext({ locale: "fr-FR", storageState });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await context.close();
  });

  for (const [browserLocale, locale] of [
    ["et-EE", "et"],
    ["ru-RU", "ru"],
  ] as const) {
    test(`/ follows the browser language (${browserLocale})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        locale: browserLocale,
        storageState,
      });
      const page = await context.newPage();
      await page.goto("/");
      await expect(page).toHaveURL(new RegExp(`/${locale}$`));
      await context.close();
    });
  }

  test("a chosen language is remembered (NEXT_LOCALE cookie)", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ locale: "en-US", storageState });
    await context.addCookies([
      { name: "NEXT_LOCALE", value: "ru", url: baseURL! },
    ]);
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/ru$/);
    await context.close();
  });

  for (const [locale, heading] of Object.entries(headings)) {
    test(`/${locale} is translated and accessible`, async ({ page }) => {
      await page.goto(`/${locale}`);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      await expectNoA11yViolations(page);
    });
  }

  test("an unknown locale returns 404", async ({ page }) => {
    const response = await page.goto("/de");
    expect(response?.status()).toBe(404);
  });
});
