import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { addPilotPerson, deleteUserByEmail } from "./helpers/db";
import { uniqueEmail } from "./helpers/mailpit";

// Projects run in parallel: each uses its own vacant (empty) seed apartment
const APARTMENT: Record<string, string> = {
  mobile: "22",
  iphone: "38",
  desktop: "59",
};

test.describe("people of an apartment", () => {
  let number = "";
  let emails: string[] = [];
  let anna = "";
  let boris = "";
  test.beforeEach(async ({}, testInfo) => {
    number = APARTMENT[testInfo.project.name] ?? "7";
    emails = [uniqueEmail("anna"), uniqueEmail("boris"), uniqueEmail("guest")];
    // Unique: leftovers of an interrupted run must not match
    anna = `Anna ${emails[0]!.slice(5, 13)}`;
    boris = `Boris ${emails[1]!.slice(6, 14)}`;
    await addPilotPerson(emails[0]!, anna, {
      apartmentNumber: number,
      relation: "owner",
      representative: true,
    });
    await addPilotPerson(emails[1]!, boris, {
      apartmentNumber: number,
      relation: "owner",
    });
  });
  test.afterEach(async () => {
    for (const email of emails) await deleteUserByEmail(email);
  });

  test("the board changes the representative, removes an owner and invites", async ({
    page,
  }) => {
    const person = (name: string) =>
      page.getByRole("listitem").filter({ hasText: name });

    await page.goto("/en/building");
    await page
      .getByRole("link", { name: new RegExp(`^Apartment ${number}\\b`) })
      .click();
    await expect(
      page.getByRole("heading", { name: `Apartment ${number}`, level: 1 }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle"); // hydrated before clicking
    await expect(person(anna)).toContainText("Owner (voting representative)");
    await expectNoA11yViolations(page);

    await page
      .getByRole("button", {
        name: `Make voting representative: ${boris}`,
      })
      .click();
    await expect(person(boris)).toContainText("(voting representative)");
    await expect(person(anna)).not.toContainText("(voting representative)");

    // Removing asks first; the only owner left becomes the representative
    await page
      .getByRole("button", { name: `Remove from the apartment: ${boris}` })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(`Remove ${boris}?`);
    await expectNoA11yViolations(page);
    await dialog
      .getByRole("button", { name: "Remove from the apartment" })
      .click();
    await expect(person(boris)).toHaveCount(0);
    await expect(person(anna)).toContainText("(voting representative)");

    // The invitation form has this apartment chosen already
    const guest = emails[2]!;
    await page.getByLabel("E-mail").fill(guest);
    await page.getByText("Resident", { exact: true }).click(); // the label
    await expect(page.getByRole("button", { name: /Apartment/ })).toContainText(
      number,
    );
    await page.getByRole("button", { name: "Send the invitation" }).click();
    await expect(page.getByRole("status")).toContainText(
      `Invitation sent to ${guest}.`,
    );
    await expect(person(guest)).toContainText("Resident");
    await person(guest)
      .getByRole("button", { name: `Cancel the invitation for ${guest}` })
      .click();
    await expect(person(guest)).toHaveCount(0);
  });
});

test.describe("board and accountant", () => {
  let email = "";
  let name = "";
  test.beforeEach(async () => {
    email = uniqueEmail("board");
    // Unique: leftovers of an interrupted run must not match
    name = `Board ${email.slice(6, 14)}`;
    await addPilotPerson(email, name, { role: "board_member" });
  });
  test.afterEach(async () => {
    await deleteUserByEmail(email);
  });

  test("the chairman removes a board member", async ({ page }) => {
    await page.goto("/en/building");
    await page.getByRole("link", { name: "Board and accountant" }).click();
    await expect(
      page.getByRole("heading", { name: "Board and accountant", level: 1 }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toContainText("Board member");
    // The chairman is replaced by invitation, not removed
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Chairman of the board" })
        .getByRole("button"),
    ).toHaveCount(0);
    await expectNoA11yViolations(page);

    await row
      .getByRole("button", {
        name: `Remove from the role: ${name}, Board member`,
      })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove from the role" })
      .click();
    await expect(row).toHaveCount(0);
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("the page does not exist", async ({ page }) => {
      await page.goto("/en/building/board");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    });
  });
});
