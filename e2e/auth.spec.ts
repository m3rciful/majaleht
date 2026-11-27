import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { requestLoginLink, signIn } from "./helpers/auth";
import { expectNoEmail, uniqueEmail, waitForEmail } from "./helpers/mailpit";

// Signed out: no saved session
test.use({ storageState: { cookies: [], origins: [] } });

// Projects run in parallel; each signs in as its own seed user, so they do
// not pick up each other's e-mails.
const userFor: Record<string, string> = {
  mobile: "board1@example.test",
  iphone: "board2@example.test",
  desktop: "accountant@example.test",
};

test.describe("signed out", () => {
  for (const path of ["/en", "/ru/profile"]) {
    test(`${path} redirects to the sign-in page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/${path.split("/")[1]}/login$`));
    });
  }

  test("sign-in page is accessible", async ({ page }) => {
    await page.goto("/en/login");
    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("setup is closed once an admin exists (seed)", async ({ page }) => {
    await page.goto("/en/setup?token=anything");
    await expect(page.getByText("The portal is already set up.")).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("an invalid address shows an error", async ({ page }) => {
    await page.goto("/en/login");
    await page.waitForLoadState("networkidle"); // hydrated, see helpers/auth.ts
    await page.getByLabel("E-mail address").fill("not-an-address");
    await page.getByRole("button", { name: "Send sign-in link" }).click();
    await expect(page.getByText("Enter a valid e-mail address.")).toBeVisible();
  });

  test("an unknown address gets the same answer but no e-mail", async ({
    page,
  }) => {
    const stranger = uniqueEmail("stranger");
    await page.goto("/en/login");
    await page.waitForLoadState("networkidle"); // hydrated, see helpers/auth.ts
    await page.getByLabel("E-mail address").fill(stranger);
    await page.getByRole("button", { name: "Send sign-in link" }).click();
    await expect(page.getByRole("status")).toContainText(stranger);
    await expectNoEmail(stranger);
  });
});

test.describe("e-mail link", () => {
  // These tests share one seed user per project: one after another
  test.describe.configure({ mode: "serial" });

  test("signs in, shows the profile and signs out", async ({
    page,
  }, testInfo) => {
    const email = userFor[testInfo.project.name]!;
    await signIn(page, email);

    await page.goto("/en/profile");
    await expect(page.getByText(email)).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/en\/login$/);
    await page.goto("/en");
    await expect(page).toHaveURL(/\/en\/login$/);
  });

  test("a link works only once", async ({ page }, testInfo) => {
    const link = await requestLoginLink(page, userFor[testInfo.project.name]!);
    await page.goto(link);
    await expect(page).toHaveURL(/\/en$/);

    await page.context().clearCookies();
    await page.goto(link);
    await expect(page).toHaveURL(/\/en\/login\?error=/);
    // Next.js has its own (empty) role="alert" route announcer
    await expect(
      page.getByRole("alert").filter({ hasText: "expired" }),
    ).toBeVisible();
  });

  test("the e-mail is in the language of the page", async ({
    page,
  }, testInfo) => {
    const email = userFor[testInfo.project.name]!;
    await requestLoginLink(page, email, "ru");
    const mail = await waitForEmail(email);
    expect(mail.subject).toBe("Ваша ссылка для входа");
  });
});
