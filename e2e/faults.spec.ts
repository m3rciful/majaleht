import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { addPilotFault, deleteFaultsByTitle } from "./helpers/db";
import { waitForEmail } from "./helpers/mailpit";

// Titles are unique per test and project: projects run in parallel against
// the same pilot building.
const unique = (label: string, project: string) =>
  `${label} ${project} ${crypto.randomUUID().slice(0, 8)}`;

// The fixture carries EXIF with a GPS position and the camera
const PHOTO = "e2e/fixtures/photo.jpg";

test.describe("fault reports", () => {
  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("reports a common-area fault with a photo; the photo has no location", async ({
      page,
      browser,
    }, testInfo) => {
      const title = unique("No light", testInfo.project.name);
      try {
        await page.goto("/en/faults");
        await expect(
          page.getByRole("heading", { name: "Fault reports", level: 1 }),
        ).toBeVisible();
        await page.getByRole("link", { name: "Report a fault" }).click();
        await expect(
          page.getByRole("heading", { name: "Report a fault", level: 1 }),
        ).toBeVisible();
        await page.waitForLoadState("networkidle"); // hydrated before typing
        await expectNoA11yViolations(page);

        // Nothing filled in: errors, nothing saved
        await page.getByRole("button", { name: "Send report" }).click();
        await expect(
          page.getByText("Fill in this field.").first(),
        ).toBeVisible();

        await page.getByRole("button", { name: /Category/ }).click();
        await page.getByRole("option", { name: "Electrical" }).click();
        await page.getByLabel("What is wrong").fill(title);
        await page.getByLabel("Details").fill("The lamp does not work.");
        await page.getByLabel("Exact place").fill("Staircase 1, 2nd floor");
        await page.getByLabel("Photos").setInputFiles(PHOTO);
        await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
        await expectNoA11yViolations(page);
        await page.getByRole("button", { name: "Send report" }).click();

        await expect(
          page.getByRole("heading", { name: title, level: 1 }),
        ).toBeVisible();
        const article = page.getByRole("article", { name: title });
        await expect(article).toContainText("New");
        await expect(article).toContainText("Common areas");
        await expect(article).toContainText("Staircase 1, 2nd floor");
        await expect(article).toContainText("Electrical");
        // The board gets the new report by e-mail
        const mail = await waitForEmail("chairman@example.test", {
          subject: title,
        });
        expect(mail.text).toContain("The lamp does not work.");
        expect(mail.text).toMatch(/\/faults\/[0-9a-f-]{36}/);
        await expectNoA11yViolations(page);

        // The stored photo has no metadata
        const src = await article
          .getByRole("img", { name: "Photo 1" })
          .getAttribute("src");
        const response = await page.request.get(src!);
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toBe("image/jpeg");
        const meta = await sharp(await response.body()).metadata();
        expect(meta.exif).toBeUndefined();
        expect(meta.width).toBe(1600);

        // Another resident sees it, but does not comment
        const other = await browser.newContext({
          storageState: storageStateFor("resident"),
        });
        const residentPage = await other.newPage();
        await residentPage.goto("/en/faults");
        await residentPage.getByRole("link", { name: title }).click();
        await expect(
          residentPage.getByRole("heading", { name: title, level: 1 }),
        ).toBeVisible();
        await expect(
          residentPage.getByText(
            "The reporter, the people of the apartment and the board can comment.",
          ),
        ).toBeVisible();
        await expect(
          residentPage.getByRole("form", { name: "Add comment" }),
        ).toHaveCount(0);
        // The photo needs access too
        const anonymous = await browser.newContext({
          storageState: { cookies: [], origins: [] },
        });
        const denied = await anonymous.request.get(
          new URL(src!, page.url()).toString(),
          { maxRedirects: 0 },
        );
        expect(denied.status()).not.toBe(200);
        await anonymous.close();
        await other.close();
      } finally {
        await deleteFaultsByTitle([title]);
      }
    });
  });

  test("the chairman changes the status, comments and deletes", async ({
    page,
    browser,
  }, testInfo) => {
    const title = unique("Leak", testInfo.project.name);
    const id = await addPilotFault({ title, apartment: "2" });
    try {
      await page.goto(`/en/faults/${id}`);
      await expect(
        page.getByRole("heading", { name: title, level: 1 }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expectNoA11yViolations(page);

      const status = page.getByRole("form", { name: "Change status" });
      await status.getByText("In progress", { exact: true }).click();
      await status.getByLabel("Note").fill("Plumber on Monday");
      await status.getByRole("button", { name: "Save status" }).click();
      const history = page.getByRole("region", { name: "History" });
      await expect(history).toContainText("Status changed to “In progress”");
      await expect(history).toContainText("Plumber on Monday");
      // The reporter (the owner) gets the change by e-mail
      const mail = await waitForEmail("owner@example.test", { subject: title });
      expect(mail.text).toContain("Plumber on Monday");
      expect(mail.text).toContain(`/faults/${id}`);

      const comment = page.getByRole("form", { name: "Add comment" });
      await comment.getByLabel("Comment").fill("Please leave the key.");
      await comment.getByRole("button", { name: "Add comment" }).click();
      await expect(history).toContainText("Please leave the key.");
      await expectNoA11yViolations(page);

      // The owner of apartment 2 sees the history; the resident of apartment 3
      // does not see the report at all
      const owner = await browser.newContext({
        storageState: storageStateFor("owner"),
      });
      const ownerPage = await owner.newPage();
      await ownerPage.goto(`/en/faults/${id}`);
      await expect(
        ownerPage.getByRole("region", { name: "History" }),
      ).toContainText("Plumber on Monday");
      await owner.close();
      const resident = await browser.newContext({
        storageState: storageStateFor("resident"),
      });
      const residentPage = await resident.newPage();
      await residentPage.goto(`/en/faults/${id}`);
      await expect(
        residentPage.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
      await resident.close();

      await page.getByRole("button", { name: "Delete" }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Fault reports", level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: title })).toHaveCount(0);
    } finally {
      await deleteFaultsByTitle([title]);
    }
  });
});
