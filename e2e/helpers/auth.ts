// Sign-in for e2e tests: request a link, read it from Mailpit, open it.
import { expect, type Page } from "@playwright/test";
import { deleteEmailsTo, extractLink, waitForEmail } from "./mailpit";

/** Seed users with a fixed login (src/db/seed/pilot.ts, SEED_LOGINS). */
export const ROLES = {
  admin: "admin@example.test",
  chairman: "chairman@example.test",
  owner: "owner@example.test",
  resident: "resident@example.test",
} as const;
export type Role = keyof typeof ROLES;

/** Saved sessions, written by e2e/auth.setup.ts (git-ignored). */
export const storageStateFor = (role: Role) => `e2e/.auth/${role}.json`;

/** Requests a sign-in link on /{locale}/login and returns it. */
export async function requestLoginLink(
  page: Page,
  email: string,
  locale = "en",
): Promise<string> {
  // Old e-mails to this address would be picked up instead of the new one
  await deleteEmailsTo(email);
  await page.goto(`/${locale}/login`);
  // On a cold dev server the page hydrates late; text typed before that is
  // reset (the field is controlled by React Aria). Wait for the scripts and
  // check the value is still there before submitting.
  await page.waitForLoadState("networkidle");
  const field = page.getByLabel(/e-mail|e-posti/i);
  await field.fill(email);
  await expect(field).toHaveValue(email);
  await page.getByRole("button", { name: /link|lingi|ссылку/i }).click();
  await expect(page.getByRole("status")).toBeVisible();

  const mail = await waitForEmail(email);
  return extractLink(mail.text, new URL(page.url()).origin);
}

/** Signs in as `email` in this page's browser context. */
export async function signIn(page: Page, email: string, locale = "en") {
  const link = await requestLoginLink(page, email, locale);
  await page.goto(link);
  await expect(page).toHaveURL(new RegExp(`/${locale}$`));
}
