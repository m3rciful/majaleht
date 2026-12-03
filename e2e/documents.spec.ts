import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers/a11y";
import { storageStateFor } from "./helpers/auth";
import { addPilotDocument, deleteDocumentsByTitle } from "./helpers/db";

// Titles are unique per test and project: projects run in parallel against
// the same pilot building.
const unique = (label: string, project: string) =>
  `${label} ${project} ${crypto.randomUUID().slice(0, 8)}`;

const PDF = "e2e/fixtures/document.pdf";

test.describe("documents", () => {
  test("the chairman uploads, versions, edits and deletes a document", async ({
    page,
  }, testInfo) => {
    // The longest scenario (upload, version, edit, delete, five axe runs):
    // ~15 s alone, close to the 30 s limit in a full parallel run
    test.slow();
    const title = unique("House rules", testInfo.project.name);
    const edited = `${title} (edited)`;
    try {
      await page.goto("/en/documents");
      await expect(
        page.getByRole("heading", { name: "Documents", level: 1 }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Add document" }).click();
      await expect(
        page.getByRole("heading", { name: "New document", level: 1 }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle"); // hydrated before typing
      await expectNoA11yViolations(page);

      // Nothing filled in: errors, nothing saved
      await page.getByRole("button", { name: "Upload" }).click();
      await expect(page.getByText("Fill in this field.")).toBeVisible();
      await expect(page.getByText("Choose a file.")).toBeVisible();

      // A file that is not a document is refused, whatever its name says
      await page.getByLabel("Title").fill(title);
      await page.getByLabel("File").setInputFiles({
        name: "rules.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("<html>not a pdf</html>"),
      });
      await page.getByRole("button", { name: "Upload" }).click();
      await expect(
        page.getByText("This file type is not accepted.", { exact: false }),
      ).toBeVisible();
      await expectNoA11yViolations(page);

      await page.getByRole("button", { name: "Category" }).click();
      await page.getByRole("option", { name: "House rules" }).click();
      await page.getByLabel("File").setInputFiles(PDF);
      await page.getByLabel("Date of the document").fill("2024-03-12");
      await page
        .getByLabel("Note")
        .first()
        .fill("Adopted by the general meeting");
      await page.getByRole("button", { name: "Upload" }).click();

      await expect(
        page.getByRole("heading", { name: title, level: 1 }),
      ).toBeVisible();
      const article = page.getByRole("article", { name: title });
      await expect(article).toContainText("House rules");
      await expect(article).toContainText("Dated March 12, 2024");
      await expect(article).toContainText("Adopted by the general meeting");
      await expectNoA11yViolations(page);

      // The file opens in the browser as a PDF
      const open = article.getByRole("link", { name: "Open document.pdf" });
      const href = await open.getAttribute("href");
      const response = await page.request.get(href!);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toBe("application/pdf");
      expect(response.headers()["content-disposition"]).toContain("inline");
      expect(response.headers()["x-content-type-options"]).toBe("nosniff");
      expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");

      // A new version: the old one stays in the list
      // Scoped: Next keeps the previous page's form hidden (Activity)
      const versionForm = page.getByRole("form", { name: "New version" });
      await versionForm.getByLabel("File").setInputFiles({
        name: "house-rules-2025.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
      });
      await page.getByRole("button", { name: "Upload version" }).click();
      await expect(
        page.getByText("The new version is uploaded."),
      ).toBeVisible();
      const versions = page.getByRole("region", { name: "Versions" });
      await expect(versions.getByRole("listitem")).toHaveCount(2);
      await expect(versions.getByRole("listitem").first()).toContainText(
        "house-rules-2025.pdf",
      );
      await expect(versions.getByRole("listitem").first()).toContainText(
        "Current",
      );
      // refresh() re-renders the page; the <title> comes back with it
      await expect(page).not.toHaveTitle("");
      await expectNoA11yViolations(page);

      // In the list under its category, with two versions
      const documentPath = new URL(page.url()).pathname;
      await page.getByRole("link", { name: "All documents" }).click();
      const group = page.getByRole("region", { name: "House rules" });
      await expect(
        group.getByRole("listitem").filter({ hasText: title }),
      ).toContainText("2 versions");
      await expectNoA11yViolations(page);
      const link = group.getByRole("link", { name: title, exact: true });
      await expect(link).toHaveAttribute("href", documentPath);
      await page.goto(documentPath);

      await page.getByRole("link", { name: "Edit" }).click();
      await expect(
        page.getByRole("heading", { name: "Edit document" }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.getByLabel("Title")).toHaveValue(title);
      await page.getByLabel("Title").fill(edited);
      // The label: HeroUI covers the input
      await page
        .getByRole("radiogroup", { name: "Who can see it" })
        .getByText("Owners", { exact: true })
        .click();
      await page.getByRole("button", { name: "Save" }).click();
      await expect(
        page.getByRole("heading", { name: edited, level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole("article", { name: edited })).toContainText(
        "Owners",
      );

      await page.getByRole("button", { name: "Delete" }).click();
      await expect(
        page.getByRole("alertdialog", { name: "Delete the document?" }),
      ).toBeVisible();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Documents", level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: edited })).toHaveCount(0);
      expect((await page.request.get(href!)).status()).toBe(404);
    } finally {
      await deleteDocumentsByTitle([title, edited]);
    }
  });

  test.describe("as a resident", () => {
    test.use({ storageState: storageStateFor("resident") });

    test("sees documents for everyone, not those for owners or the board", async ({
      page,
    }, testInfo) => {
      const project = testInfo.project.name;
      const forAll = unique("For all", project);
      const forOwners = unique("For owners", project);
      const forBoard = unique("For board", project);
      try {
        await addPilotDocument({ title: forAll });
        const ownersId = await addPilotDocument({
          title: forOwners,
          visibility: "owners",
        });
        await addPilotDocument({ title: forBoard, visibility: "board" });

        await page.goto("/en/documents");
        await expect(page.getByRole("link", { name: forAll })).toBeVisible();
        await expect(page.getByRole("link", { name: forOwners })).toHaveCount(
          0,
        );
        await expect(page.getByRole("link", { name: forBoard })).toHaveCount(0);
        await expect(
          page.getByRole("link", { name: "Add document" }),
        ).toHaveCount(0);
        await expectNoA11yViolations(page);

        // Not by a direct link either (pages stream, so check the text)
        for (const path of [`/en/documents/${ownersId}`, "/en/documents/new"]) {
          await page.goto(path);
          await expect(
            page.getByRole("heading", { name: "Page not found" }),
          ).toBeVisible();
        }
        expect(
          (await page.request.get(`/en/documents/${ownersId}/file`)).status(),
        ).toBe(404);
      } finally {
        await deleteDocumentsByTitle([forAll, forOwners, forBoard]);
      }
    });
  });

  test.describe("as an owner", () => {
    test.use({ storageState: storageStateFor("owner") });

    test("sees documents for owners, not those for the board", async ({
      page,
    }, testInfo) => {
      const project = testInfo.project.name;
      const forOwners = unique("For owners", project);
      const forBoard = unique("For board", project);
      try {
        await addPilotDocument({ title: forOwners, visibility: "owners" });
        const boardId = await addPilotDocument({
          title: forBoard,
          visibility: "board",
        });

        await page.goto("/en/documents");
        const item = page.getByRole("listitem").filter({ hasText: forOwners });
        await expect(item).toBeVisible();
        await expect(item).toContainText("Owners");
        await expect(page.getByRole("link", { name: forBoard })).toHaveCount(0);
        await expectNoA11yViolations(page);
        await page.goto(`/en/documents/${boardId}`);
        await expect(
          page.getByRole("heading", { name: "Page not found" }),
        ).toBeVisible();
      } finally {
        await deleteDocumentsByTitle([forOwners, forBoard]);
      }
    });
  });
});
