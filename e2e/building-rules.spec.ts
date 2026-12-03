import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import {
  addPilotDocument,
  deleteDocumentsByTitle,
  getPilotRules,
  setPilotRules,
} from "./helpers/db";

test.describe("building rules", () => {
  test("the chairman opens the rules; invalid values are not saved", async ({
    page,
  }) => {
    await page.goto("/en/building");
    await page.getByRole("link", { name: "Building rules" }).click();
    await expect(
      page.getByRole("heading", { name: "Building rules", level: 1 }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle"); // hydrated before typing
    await expect(
      page.getByRole("radio", { name: "One vote per apartment" }),
    ).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: "Submit meter readings" }),
    ).toBeChecked();
    await expectNoA11yViolations(page);

    await page.getByLabel("Deadline: day of the month").fill("40");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Check the value.")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  // These tests save the rules of the pilot building and restore them
  // afterwards. Only one project runs them, one after the other: run in
  // parallel, one test would take the other's changes as the rules to
  // restore and leave them in the database.
  test.describe("saving", () => {
    test.describe.configure({ mode: "serial" });
    test.beforeEach(({}, testInfo) => {
      test.skip(
        testInfo.project.name !== "desktop",
        "the pilot rules are shared: one project saves",
      );
    });

    test("the chairman changes the deadline and the categories", async ({
      page,
    }) => {
      const before = await getPilotRules();
      try {
        await page.goto("/en/building/rules");
        await page.waitForLoadState("networkidle");
        // 31, not earlier: e2e/readings.spec.ts may submit at the same time
        await page.getByLabel("Deadline: day of the month").fill("31");
        const faults = page.getByRole("region", { name: "Fault reports" });
        await faults.getByText("Cleaning", { exact: true }).click(); // the label
        await faults.getByLabel("New category").fill("Parking");
        await faults.getByRole("button", { name: "Add", exact: true }).click();
        await expect(
          page.getByRole("button", { name: "Remove: Parking" }),
        ).toBeVisible();
        await page.getByRole("button", { name: "Save" }).click();
        await expect(page.getByRole("status")).toHaveText("Saved.");

        await page.reload();
        await expect(page.getByLabel("Deadline: day of the month")).toHaveValue(
          "31",
        );
        await expect(
          page.getByRole("checkbox", { name: "Cleaning" }),
        ).not.toBeChecked();
        await expect(
          page.getByRole("list", { name: "Your own categories" }),
        ).toContainText("Parking");
      } finally {
        await setPilotRules(before);
      }
    });

    test("the chairman sets document categories and the statutes", async ({
      page,
    }) => {
      const before = await getPilotRules();
      const title = `Statutes ${crypto.randomUUID().slice(0, 8)}`;
      const id = await addPilotDocument({ title, category: "statutes" });
      try {
        await page.goto("/en/building/rules");
        await page.waitForLoadState("networkidle");
        const documents = page.getByRole("region", { name: "Documents" });
        await documents.getByText("Contracts", { exact: true }).click();
        await documents.getByLabel("New document category").fill("Insurance");
        await documents
          .getByRole("button", { name: "Add", exact: true })
          .click();
        await documents.getByRole("button", { name: /Statutes/ }).click();
        await page.getByRole("option", { name: title }).click();
        await page.getByRole("button", { name: "Save" }).click();
        await expect(page.getByRole("status")).toHaveText("Saved.");
        await expectNoA11yViolations(page);

        await page.reload();
        await expect(
          documents.getByRole("checkbox", { name: "Contracts" }),
        ).not.toBeChecked();
        await expect(
          documents.getByRole("list", { name: "Your own document categories" }),
        ).toContainText("Insurance");
        await expect(
          documents.getByRole("link", { name: "Open the statutes" }),
        ).toHaveAttribute("href", `/en/documents/${id}`);

        // The upload form offers the building's categories
        await page.goto("/en/documents/new");
        await page.waitForLoadState("networkidle");
        await page.getByRole("button", { name: "Category" }).click();
        await expect(
          page.getByRole("option", { name: "Insurance" }),
        ).toBeVisible();
        await expect(
          page.getByRole("option", { name: "Contracts" }),
        ).toHaveCount(0);
      } finally {
        await setPilotRules(before);
        await deleteDocumentsByTitle([title]);
      }
    });
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("the page does not exist", async ({ page }) => {
      await page.goto("/en/building/rules");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    });
  });
});
