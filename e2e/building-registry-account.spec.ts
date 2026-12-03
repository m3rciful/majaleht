import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import {
  deletePilotCredentials,
  getPilotKuName,
  setPilotKuName,
} from "./helpers/db";
import { REGISTRY_STUB_COOKIE } from "../src/lib/registry/stub";

test.describe("Äriregister account of the building", () => {
  // The pilot building has one account: one project changes it, one test
  // after the other
  test.describe.configure({ mode: "serial" });
  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "the pilot account is shared: one project changes it",
    );
    await deletePilotCredentials();
    // The dev server asks the registry stub (e2e/registry-stub.ts)
    await page
      .context()
      .addCookies([
        { name: REGISTRY_STUB_COOKIE, value: "1", url: baseURL ?? "" },
      ]);
  });
  test.afterEach(async () => {
    await deletePilotCredentials();
  });

  test("the chairman saves, checks and removes the account", async ({
    page,
  }) => {
    await page.goto("/en/building");
    await page.getByRole("link", { name: "Äriregister", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Äriregister", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("No account saved yet.")).toBeVisible();
    await page.waitForLoadState("networkidle"); // hydrated before typing

    // A refused account is not saved
    await page.getByLabel("Username").fill("e2e-user");
    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Check and save" }).click();
    await expect(
      page.getByText(
        "Äriregister refused the account, it was not saved: Incorrect user name or password.",
      ),
    ).toBeVisible();
    await expect(page.getByText("No account saved yet.")).toBeVisible();

    await page.getByLabel("Password").fill("right");
    await page.getByRole("button", { name: "Check and save" }).click();
    await expect(page.getByText("Saved. The account works.")).toBeVisible();
    const stored = page.getByRole("region", { name: "Saved account" });
    await expect(stored.getByText("e2e-user")).toBeVisible();
    await expect(stored.getByText("saved, hidden")).toBeVisible();
    await expect(page.getByText(/right/)).toHaveCount(0);
    await expectNoA11yViolations(page);

    await stored.getByRole("button", { name: "Check the connection" }).click();
    await expect(stored.getByText("The account works.")).toBeVisible();

    await stored.getByRole("button", { name: "Remove" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove" })
      .click();
    await expect(page.getByText("No account saved yet.")).toBeVisible();
  });

  test("the chairman takes over the KÜ name from Äriregister", async ({
    page,
  }) => {
    const before = await getPilotKuName();
    try {
      await page.goto("/en/building/registry");
      await page.waitForLoadState("networkidle"); // hydrated before typing
      await page.getByLabel("Username").fill("e2e-user");
      await page.getByLabel("Password").fill("right");
      await page.getByRole("button", { name: "Check and save" }).click();
      await expect(page.getByText("Saved. The account works.")).toBeVisible();

      const ku = page.getByRole("region", {
        name: "The association in Äriregister",
      });
      await ku
        .getByRole("button", { name: "Compare with Äriregister" })
        .click();
      const found = ku.getByRole("region", { name: "In Äriregister" });
      await expect(
        found.getByText("Näidiselinn, Näidise tn 1 korteriühistu (differs)"),
      ).toBeVisible();
      await expect(found.getByText("Registered")).toBeVisible();
      await expect(
        found.getByText("Näidise maakond, Näidiselinn, Näidise tn 1"),
      ).toBeVisible();
      await expectNoA11yViolations(page);

      await found
        .getByRole("button", { name: "Take over name and registry code" })
        .click();
      await expect(
        ku.getByText(
          "Saved: the association's name and registry code are taken from Äriregister.",
        ),
      ).toBeVisible();
      await expect(
        ku.getByText("Näidiselinn, Näidise tn 1 korteriühistu"),
      ).toBeVisible();
      await ku
        .getByRole("button", { name: "Compare with Äriregister" })
        .click();
      await expect(ku.getByText("Matches Äriregister.")).toBeVisible();
    } finally {
      await setPilotKuName(before);
    }
  });
});

test.describe("not for residents", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("the page does not exist for an owner", async ({ page }) => {
    await page.goto("/en/building/registry");
    await expect(
      page.getByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });
});
