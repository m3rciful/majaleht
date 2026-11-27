import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import {
  addPilotPerson,
  deleteUserByEmail,
  pilotApartmentId,
} from "./helpers/db";
import { uniqueEmail } from "./helpers/mailpit";

test.describe("apartment page", () => {
  test.describe("as the owner of apartment 2", () => {
    test.use({ storageState: storageStateFor("owner") });
    let email = "";
    let name = "";
    test.beforeEach(async () => {
      email = uniqueEmail("tenant");
      // Unique: projects run in parallel in the same apartment
      name = `Tenant ${email.slice(7, 15)}`;
      await addPilotPerson(email, name, {
        apartmentNumber: "2",
        relation: "resident",
      });
    });
    test.afterEach(async () => {
      await deleteUserByEmail(email);
    });

    test("gives a resident a permission and removes them", async ({ page }) => {
      await page.goto("/en/profile");
      await page.getByRole("link", { name: "Apartment 2" }).click();
      await expect(
        page.getByRole("heading", { name: "Apartment 2", level: 1 }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle"); // hydrated before clicking
      const card = page.getByRole("listitem").filter({ hasText: name });
      // Building defaults are listed, not offered
      await expect(card).toContainText(
        "Every resident may: Submit meter readings, Report faults",
      );
      await expect(
        card.getByRole("checkbox", { name: "Submit meter readings" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Invite a resident" }),
      ).toBeVisible();
      await expectNoA11yViolations(page);

      await card.getByText("Invite people to the apartment").click(); // label
      await card.getByRole("button", { name: "Save permissions" }).click();
      await expect(card.getByRole("status")).toHaveText("Saved.");
      await page.reload();
      await expect(
        card.getByRole("checkbox", { name: "Invite people to the apartment" }),
      ).toBeChecked();

      await card
        .getByRole("button", { name: `Remove from the apartment: ${name}` })
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Remove from the apartment" })
        .click();
      await expect(card).toHaveCount(0);
    });

    test("another apartment does not exist", async ({ page }) => {
      await page.goto(`/en/apartment/${await pilotApartmentId("3")}`);
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    });
  });

  test.describe("as a resident who may invite", () => {
    test.use({ storageState: storageStateFor("resident") });

    test("sees the people but cannot change the owner or themselves", async ({
      page,
    }) => {
      await page.goto(`/en/apartment/${await pilotApartmentId("3")}`);
      await expect(
        page.getByRole("heading", { name: "Apartment 3", level: 1 }),
      ).toBeVisible();
      const me = page.getByRole("listitem").filter({ hasText: "(you)" });
      await expect(me).toBeVisible();
      await expect(me.getByRole("button")).toHaveCount(0);
      const owner = page
        .getByRole("listitem")
        .filter({ hasText: "Owner (voting representative)" });
      await expect(owner.getByRole("button")).toHaveCount(0);
      await expectNoA11yViolations(page);
    });
  });
});
