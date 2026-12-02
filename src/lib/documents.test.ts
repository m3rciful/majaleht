import { describe, expect, it } from "vitest";
import {
  cleanFileName,
  contentDisposition,
  detectDocumentType,
  documentCategoryOptions,
  fileTypeLabel,
  groupByCategory,
  newDocumentSchema,
  opensInBrowser,
  readableVisibilities,
  versionSchema,
} from "./documents";
import type { BuildingAccess } from "./permissions";

const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0]);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37);
const ZIP = bytes(0x50, 0x4b, 0x03, 0x04);
const OLE = bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);

describe("detectDocumentType", () => {
  it("recognizes a PDF by its content, whatever the name", () => {
    expect(detectDocumentType(PDF, "Põhikiri.pdf")).toBe("application/pdf");
    expect(detectDocumentType(PDF, "scan")).toBe("application/pdf");
  });

  it("tells office formats apart by the extension of the container", () => {
    expect(detectDocumentType(ZIP, "kodukord.DOCX")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(detectDocumentType(ZIP, "eelarve.ods")).toBe(
      "application/vnd.oasis.opendocument.spreadsheet",
    );
    expect(detectDocumentType(OLE, "old.xls")).toBe("application/vnd.ms-excel");
  });

  it("refuses anything else", () => {
    // A zip that does not claim to be a document
    expect(detectDocumentType(ZIP, "archive.zip")).toBeNull();
    // HTML renamed to .pdf is not served as a PDF
    expect(
      detectDocumentType(new TextEncoder().encode("<html>"), "x.pdf"),
    ).toBeNull();
    expect(detectDocumentType(OLE, "x.docx")).toBeNull();
    expect(detectDocumentType(new Uint8Array(), "empty.pdf")).toBeNull();
  });
});

describe("file helpers", () => {
  it("opens only PDFs in the browser", () => {
    expect(opensInBrowser("application/pdf")).toBe(true);
    expect(opensInBrowser("application/msword")).toBe(false);
  });

  it("labels types", () => {
    expect(fileTypeLabel("application/pdf")).toBe("PDF");
    expect(fileTypeLabel("application/x-unknown")).toBe("");
  });

  it("cleans uploaded names", () => {
    expect(cleanFileName("C:\\Users\\x\\Põhikiri 2024.pdf")).toBe(
      "Põhikiri 2024.pdf",
    );
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("a\u0000b\nc.pdf")).toBe("abc.pdf");
    expect(cleanFileName("")).toBe("document");
  });

  it("keeps the UTF-8 name in Content-Disposition with an ASCII fallback", () => {
    expect(contentDisposition("Põhikiri (2024).pdf", "inline")).toBe(
      `inline; filename="Pohikiri (2024).pdf"; filename*=UTF-8''P%C3%B5hikiri%20%282024%29.pdf`,
    );
    expect(contentDisposition('Устав "new".doc', "attachment")).toBe(
      `attachment; filename=" _new_.doc"; filename*=UTF-8''%D0%A3%D1%81%D1%82%D0%B0%D0%B2%20%22new%22.doc`,
    );
  });
});

describe("forms", () => {
  it("parses a new document", () => {
    expect(
      newDocumentSchema.parse({
        title: "  Põhikiri ",
        category: "statutes",
        visibility: "residents",
        documentDate: "2024-03-12",
        note: "",
      }),
    ).toEqual({
      title: "Põhikiri",
      category: "statutes",
      visibility: "residents",
      documentDate: "2024-03-12",
      note: null,
    });
  });

  it("reports wrong fields", () => {
    const result = newDocumentSchema.safeParse({
      title: " ",
      category: " ",
      visibility: "everyone",
      documentDate: "2024-02-30",
      note: "x".repeat(501),
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ["title", "required"],
      ["category", "invalid"],
      ["visibility", "invalid"],
      ["documentDate", "invalid"],
      ["note", "tooLong"],
    ]);
  });

  it("allows a version without date or note", () => {
    expect(versionSchema.parse({ documentDate: "", note: " " })).toEqual({
      documentDate: null,
      note: null,
    });
  });
});

describe("readableVisibilities", () => {
  const access = (a: Partial<BuildingAccess>): BuildingAccess => ({
    isSystemAdmin: false,
    roles: [],
    memberships: [],
    residentDefaults: [],
    ...a,
  });
  const member = (
    relation: "owner" | "resident",
    permissions: BuildingAccess["memberships"][number]["permissions"] = [],
  ) => ({
    apartmentId: "a1",
    relation,
    isVotingRepresentative: false,
    permissions,
  });

  it("gives the board everything", () => {
    expect(readableVisibilities(access({ roles: ["board_member"] }))).toEqual([
      "residents",
      "owners",
      "board",
    ]);
  });

  it("gives owners and allowed residents the owners' documents", () => {
    expect(
      readableVisibilities(access({ memberships: [member("owner")] })),
    ).toEqual(["residents", "owners"]);
    expect(
      readableVisibilities(
        access({ memberships: [member("resident", ["documents.owners"])] }),
      ),
    ).toEqual(["residents", "owners"]);
    expect(
      readableVisibilities(
        access({
          memberships: [member("resident")],
          residentDefaults: ["documents.owners"],
        }),
      ),
    ).toEqual(["residents", "owners"]);
  });

  it("gives other residents only the residents' documents", () => {
    expect(
      readableVisibilities(access({ memberships: [member("resident")] })),
    ).toEqual(["residents"]);
  });

  it("gives nothing to people outside the building", () => {
    expect(readableVisibilities(access({}))).toBeNull();
    expect(readableVisibilities(access({ isSystemAdmin: true }))).toBeNull();
    expect(readableVisibilities(access({ roles: ["accountant"] }))).toBeNull();
  });
});

describe("categories of a building", () => {
  const building = ["statutes", "Insurance", "other"];

  it("offers the building's categories and the document's own", () => {
    expect(documentCategoryOptions(building)).toEqual(building);
    expect(documentCategoryOptions(building, "Insurance")).toEqual(building);
    // Removed from the rules since: still offered for this document
    expect(documentCategoryOptions(building, "budget")).toEqual([
      ...building,
      "budget",
    ]);
  });

  it("groups in the building's order; removed categories come last", () => {
    const docs = [
      { title: "a", category: "other" },
      { title: "b", category: "Lift" },
      { title: "c", category: "statutes" },
      { title: "d", category: "budget" },
      { title: "e", category: "other" },
    ];
    expect(
      groupByCategory(building, docs).map((g) => [
        g.category,
        g.items.map((d) => d.title),
      ]),
    ).toEqual([
      ["statutes", ["c"]],
      ["other", ["a", "e"]],
      ["budget", ["d"]],
      ["Lift", ["b"]],
    ]);
  });
});
