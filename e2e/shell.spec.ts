import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";

// Needs the seeded pilot building (npm run db:seed; CI seeds before e2e).
// Until e-mail login, development signs in as the seed chairman.

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 768;

/** The navigation visible on this screen size (tab bar or sidebar). */
const mainNav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });

test.describe("app shell", () => {
  test("navigates between sections and marks the current one", async ({
    page,
  }) => {
    await page.goto("/en");
    const nav = mainNav(page);
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await nav.getByRole("link", { name: "Readings" }).click();
    await expect(page).toHaveURL(/\/en\/readings$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Meter readings" }),
    ).toBeVisible();
    await expect(nav.getByRole("link", { name: "Readings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("uses a tab bar on phones and a sidebar on desktop", async ({
    page,
  }) => {
    await page.goto("/en");
    const box = await mainNav(page).boundingBox();
    const viewport = page.viewportSize()!;
    if (isDesktop(page)) {
      // Sidebar: left column
      expect(box!.x).toBeLessThan(viewport.width / 3);
    } else {
      // Tab bar sits at the bottom of the screen
      expect(box!.y + box!.height).toBeCloseTo(viewport.height, -1);
    }
  });

  test("shows the building in the header", async ({ page }) => {
    await page.goto("/en");
    await expect(
      page.getByRole("banner").getByText("Ahtme mnt 35, Kohtla-Järve"),
    ).toBeVisible();
  });

  test("profile shows the signed-in user and roles", async ({ page }) => {
    await page.goto("/en/profile");
    await expect(page.getByText("chairman@example.test").first()).toBeVisible();
    await expect(page.getByText("Chairman of the board")).toBeVisible();
    await expect(page.getByText(/Owner, Apartment 12/)).toBeVisible();
  });

  test("language can be changed in the profile and is remembered", async ({
    page,
    context,
  }) => {
    await page.goto("/en/profile");
    // Click the label: the radio stays on the old value until the page
    // reloads in the new language, so Playwright's check() would fail
    await page.getByText("Eesti", { exact: true }).click();
    await expect(page).toHaveURL(/\/et\/profile$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Profiil" }),
    ).toBeVisible();

    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "NEXT_LOCALE")?.value).toBe("et");

    await page.goto("/");
    await expect(page).toHaveURL(/\/et$/);
  });

  for (const path of ["/en", "/en/readings", "/en/profile", "/ru/profile"]) {
    test(`${path} has no accessibility violations`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoA11yViolations(page);
    });
  }

  test("content is not hidden behind the tab bar", async ({ page }) => {
    await page.goto("/en");
    const main = page.locator("main");
    const padding = await main.evaluate(
      (el) => parseFloat(getComputedStyle(el).paddingBottom) || 0,
    );
    if (!isDesktop(page)) expect(padding).toBeGreaterThanOrEqual(56);
  });
});
