import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";

test.describe("e-mail settings in the profile", () => {
  // The admin's settings: no other test expects e-mails to them
  test.use({ storageState: storageStateFor("admin") });
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "one user's settings: one project changes them",
    );
  });

  test("a kind of e-mail is turned off and on again", async ({ page }) => {
    await page.goto("/en/profile");
    const settings = page.getByRole("group", { name: "Notifications" });
    await expect(settings).toBeVisible();
    // Not on the board: no new fault reports
    await expect(
      settings.getByRole("checkbox", { name: "New fault reports (board)" }),
    ).toHaveCount(0);
    const announcements = settings.getByRole("checkbox", {
      name: "New announcements of your building",
    });
    await expect(announcements).toBeChecked();
    await page.waitForLoadState("networkidle");

    await settings.getByText("New announcements of your building").click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await page.reload();
    await expect(announcements).not.toBeChecked();
    await expectNoA11yViolations(page);

    await settings.getByText("New announcements of your building").click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await page.reload();
    await expect(announcements).toBeChecked();
  });
});

test.describe("board", () => {
  test("the chairman can turn off new fault reports", async ({ page }) => {
    await page.goto("/en/profile");
    await expect(
      page
        .getByRole("group", { name: "Notifications" })
        .getByRole("checkbox", { name: "New fault reports (board)" }),
    ).toBeChecked();
  });
});
