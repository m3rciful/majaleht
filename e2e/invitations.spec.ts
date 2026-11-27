import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { deleteUserByEmail, inviteResidentToPilot } from "./helpers/db";
import { extractLink, uniqueEmail, waitForEmail } from "./helpers/mailpit";

// The invited person has no account: no session
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("accepting an invitation", () => {
  let email = "";
  test.beforeEach(() => {
    email = uniqueEmail("invited");
  });
  test.afterEach(async () => {
    await deleteUserByEmail(email);
  });

  test("a new resident accepts, signs in and sees the apartment", async ({
    page,
  }) => {
    const token = await inviteResidentToPilot(email, "5");
    await page.goto(`/en/invite/${token}`);
    await expect(page.getByText(/invites you to Ahtme mnt 35/)).toContainText(
      "Resident, Apartment 5",
    );
    await expectNoA11yViolations(page);

    await page.waitForLoadState("networkidle"); // hydrated before typing
    const name = page.getByLabel("Your name");
    await name.fill("Uus Elanik");
    await expect(name).toHaveValue("Uus Elanik");
    await page.getByRole("button", { name: "Accept the invitation" }).click();
    await expect(page.getByRole("status")).toContainText(email);

    const mail = await waitForEmail(email);
    await page.goto(extractLink(mail.text, new URL(page.url()).origin));
    await expect(page).toHaveURL(/\/en$/);
    await page.goto("/en/profile");
    await expect(page.getByText("Uus Elanik")).toBeVisible();
    await expect(page.getByText("Resident, Apartment 5")).toBeVisible();

    // The link works only once
    await page.goto(`/en/invite/${token}`);
    await expect(
      page.getByText("This invitation was already accepted."),
    ).toBeVisible();
  });

  test("an expired invitation cannot be accepted", async ({ page }) => {
    const token = await inviteResidentToPilot(email, "6", { expired: true });
    await page.goto(`/en/invite/${token}`);
    await expect(page.getByText(/has expired/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Accept the invitation" }),
    ).toHaveCount(0);
  });

  test("an unknown token shows an error", async ({ page }) => {
    await page.goto("/en/invite/not-a-real-token");
    await expect(
      page.getByText("This invitation link is not valid."),
    ).toBeVisible();
  });
});
