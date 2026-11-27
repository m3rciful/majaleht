import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { deleteUserByEmail } from "./helpers/db";
import { extractLink, uniqueEmail, waitForEmail } from "./helpers/mailpit";

async function openInvitations(page: Page) {
  await page.goto("/en/invitations");
  await expect(
    page.getByRole("heading", { name: "Invitations", level: 1 }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle"); // hydrated before typing
}

async function fillEmail(page: Page, email: string) {
  const field = page.getByLabel("E-mail");
  await field.fill(email);
  await expect(field).toHaveValue(email);
}

test.describe("invitation form", () => {
  let email = "";
  test.beforeEach(() => {
    email = uniqueEmail("invitee");
  });
  test.afterEach(async () => {
    await deleteUserByEmail(email);
  });

  test("the chairman invites a resident, then cancels the invitation", async ({
    page,
  }) => {
    await page.goto("/en/profile");
    await page.getByRole("link", { name: "Invite people" }).click();
    await expect(page).toHaveURL(/\/en\/invitations$/);
    await page.waitForLoadState("networkidle");
    // The chairman may invite the board, not another chairman
    await expect(
      page.getByRole("radio", { name: "Board member" }),
    ).toBeVisible();
    await expect(
      page.getByRole("radio", { name: "Chairman of the board" }),
    ).toHaveCount(0);
    await expectNoA11yViolations(page);

    // An apartment is required for residents
    await fillEmail(page, email);
    await page.getByText("Resident", { exact: true }).click(); // the label: HeroUI covers the input
    await expect(page.getByRole("radio", { name: "Resident" })).toBeChecked();
    await page.getByRole("button", { name: "Send the invitation" }).click();
    await expect(page.getByText("Choose an apartment.")).toBeVisible();

    await page.getByRole("button", { name: /Apartment/ }).click();
    await page.getByRole("option", { name: "7", exact: true }).click();
    await page.getByRole("button", { name: "Send the invitation" }).click();
    await expect(page.getByRole("status")).toContainText(
      `Invitation sent to ${email}.`,
    );

    const mail = await waitForEmail(email);
    expect(mail.text).toContain("Resident, Apartment 7");
    const link = extractLink(mail.text, new URL(page.url()).origin);

    const item = page.getByRole("listitem").filter({ hasText: email });
    await expect(item).toContainText("Resident, Apartment 7");
    await expectNoA11yViolations(page);
    await item
      .getByRole("button", { name: `Cancel the invitation for ${email}` })
      .click();
    await expect(item).toHaveCount(0);

    await page.goto(link);
    await expect(
      page.getByText("This invitation was cancelled."),
    ).toBeVisible();
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("only residents of the own apartment", async ({ page }) => {
      await openInvitations(page);
      await expect(page.getByRole("radio")).toHaveCount(1);
      await expect(page.getByRole("radio", { name: "Resident" })).toBeChecked();
      await expect(
        page.getByRole("button", { name: /Apartment/ }),
      ).toContainText("2");
      await expectNoA11yViolations(page);

      await fillEmail(page, email);
      await page.getByRole("button", { name: "Send the invitation" }).click();
      await expect(page.getByRole("status")).toContainText(email);
      const mail = await waitForEmail(email);
      expect(mail.text).toContain("Resident, Apartment 2");
    });
  });
});
