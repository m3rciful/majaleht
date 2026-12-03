import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { addPilotAnnouncement, deleteAnnouncementsByTitle } from "./helpers/db";
import { waitForEmail } from "./helpers/mailpit";

// Titles are unique per test and project: projects run in parallel against
// the same pilot building.
const unique = (label: string, project: string) =>
  `${label} ${project} ${crypto.randomUUID().slice(0, 8)}`;

test.describe("announcements", () => {
  test("the chairman publishes, edits and deletes an announcement", async ({
    page,
  }, testInfo) => {
    // Long, and waits for the e-mail to the people of the building
    test.setTimeout(60_000);
    const title = unique("Water off", testInfo.project.name);
    const edited = `${title} (edited)`;
    try {
      await page.goto("/en");
      await page.getByRole("link", { name: "New announcement" }).click();
      await expect(
        page.getByRole("heading", { name: "New announcement", level: 1 }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle"); // hydrated before typing
      await expectNoA11yViolations(page);

      // Nothing filled in: errors, nothing saved
      await page.getByRole("button", { name: "Publish" }).click();
      await expect(page.getByText("Fill in this field.").first()).toBeVisible();

      await page.getByLabel("Title").fill(title);
      await page
        .getByRole("textbox", { name: "Text" })
        .fill("Hot water is off on **Monday**.\n\n- from 9\n- to 15");
      await page.getByRole("tab", { name: "Preview" }).click();
      await expect(
        page.getByRole("tabpanel").getByText("Monday", { exact: true }),
      ).toHaveJSProperty("tagName", "STRONG");
      await expectNoA11yViolations(page);
      await page.getByRole("tab", { name: "Write" }).click();

      // An end date in the past is refused
      await page.getByLabel("Show until").fill("2020-01-01");
      await page.getByRole("button", { name: "Publish" }).click();
      await expect(
        page.getByText("This date has already passed."),
      ).toBeVisible();
      await page.getByLabel("Show until").fill("");
      await page.getByText("Pin to the top").click();
      await page.getByRole("button", { name: "Publish" }).click();

      await expect(
        page.getByRole("heading", { name: title, level: 1 }),
      ).toBeVisible();
      // By role: Next keeps the previous pages hidden (Activity), text
      // queries would find them too
      await expect(page.getByRole("article", { name: title })).toContainText(
        "Pinned",
      );
      await expect(
        page.getByRole("listitem").getByText("from 9"),
      ).toBeVisible();
      await expectNoA11yViolations(page);

      // The people of the building get it by e-mail (in each one's
      // language: the texts are checked in src/lib/email)
      // ~140 e-mails go out one by one: give it time under load
      const mail = await waitForEmail("resident@example.test", {
        subject: title,
        timeoutMs: 30_000,
      });
      expect(mail.text).toContain("Hot water is off on **Monday**.");
      expect(mail.text).toMatch(/\/announcements\/[0-9a-f-]{36}/);

      // On the home page, pinned, above the others
      await page.getByRole("link", { name: "All announcements" }).click();
      await expect(page.getByRole("article", { name: title })).toContainText(
        "Pinned",
      );
      await page.getByRole("link", { name: title }).click();

      await page.getByRole("link", { name: "Edit" }).click();
      await expect(
        page.getByRole("heading", { name: "Edit announcement" }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.getByLabel("Title")).toHaveValue(title);
      await page.getByLabel("Title").fill(edited);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(
        page.getByRole("heading", { name: edited, level: 1 }),
      ).toBeVisible();

      await page.getByRole("button", { name: "Delete" }).click();
      await expect(
        page.getByRole("alertdialog", { name: "Delete this announcement?" }),
      ).toBeVisible();
      await expectNoA11yViolations(page);
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Announcements", level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole("article", { name: edited })).toHaveCount(0);
    } finally {
      await deleteAnnouncementsByTitle([title, edited]);
    }
  });

  test.describe("as a resident of staircase 1", () => {
    test.use({ storageState: storageStateFor("resident") });
    const titles = { whole: "", mine: "", other: "", expired: "" };
    const ids = { other: "", expired: "" };

    test.beforeEach(async ({}, testInfo) => {
      const p = testInfo.project.name;
      titles.whole = unique("Whole building", p);
      titles.mine = unique("Staircase one", p);
      titles.other = unique("Staircase two", p);
      titles.expired = unique("Expired", p);
      await addPilotAnnouncement({ title: titles.whole });
      await addPilotAnnouncement({ title: titles.mine, staircase: 1 });
      ids.other = await addPilotAnnouncement({
        title: titles.other,
        staircase: 2,
      });
      ids.expired = await addPilotAnnouncement({
        title: titles.expired,
        visibleUntil: "2020-01-01",
      });
    });
    test.afterEach(async () => {
      await deleteAnnouncementsByTitle(Object.values(titles));
    });

    test("sees the building's and their staircase's, cannot publish", async ({
      page,
    }) => {
      await page.goto("/en");
      await expect(
        page.getByRole("article", { name: titles.whole }),
      ).toBeVisible();
      await expect(
        page.getByRole("article", { name: titles.mine }),
      ).toContainText("Staircase 1");
      await expect(
        page.getByRole("article", { name: titles.other }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("article", { name: titles.expired }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "New announcement" }),
      ).toHaveCount(0);
      await expectNoA11yViolations(page);

      await page.getByRole("link", { name: titles.mine }).click();
      await expect(
        page.getByRole("heading", { name: titles.mine, level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
      await expectNoA11yViolations(page);
    });

    test("gets a 404 for other staircases, expired ones and the form", async ({
      page,
    }) => {
      for (const path of [
        `/en/announcements/${ids.other}`,
        `/en/announcements/${ids.expired}`,
        "/en/announcements/new",
        `/en/announcements/${ids.other}/edit`,
      ]) {
        await page.goto(path);
        await expect(
          page.getByRole("heading", { name: "Page not found" }),
        ).toBeVisible();
      }
    });
  });
});
