// Documents: categories, the forms, who sees what and which files are
// accepted (docs/data-model.md, "Документы"). Pure: used by the server and
// the forms.
import { z } from "zod";
import {
  DOCUMENT_VISIBILITIES,
  type DocumentVisibility,
} from "@/db/schema/enums";
import { isRealDate } from "./dates";
import { can, type BuildingAccess } from "./permissions";

/**
 * Category codes the app translates; the default categories of a building.
 * A building chooses its own list in the rules (`documentCategories`), where
 * other categories are names as typed.
 */
export const DOCUMENT_CATEGORIES = [
  "statutes",
  "house_rules",
  "parking_rules",
  "meeting_minutes",
  "budget",
  "annual_report",
  "contract",
  "other",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const isDocumentCategory = (c: string): c is DocumentCategory =>
  (DOCUMENT_CATEGORIES as readonly string[]).includes(c);

/**
 * Categories the form offers: the building's, plus the document's current
 * one if the board has since removed it from the rules.
 */
export function documentCategoryOptions(
  buildingCategories: readonly string[],
  current?: string,
): string[] {
  return current === undefined || buildingCategories.includes(current)
    ? [...buildingCategories]
    : [...buildingCategories, current];
}

/**
 * Documents grouped by category in the building's order. Categories no
 * longer in the rules still show, after the others (by name), so no
 * document is hidden.
 */
export function groupByCategory<T extends { category: string }>(
  buildingCategories: readonly string[],
  documents: T[],
): { category: string; items: T[] }[] {
  const extra = [...new Set(documents.map((d) => d.category))]
    .filter((c) => !buildingCategories.includes(c))
    .sort((a, b) => a.localeCompare(b));
  return [...buildingCategories, ...extra]
    .map((category) => ({
      category,
      items: documents.filter((d) => d.category === category),
    }))
    .filter((g) => g.items.length > 0);
}

export const TITLE_MAX = 120;
export const NOTE_MAX = 500;
/** Larger files are refused (next.config.ts allows a bit more per request). */
export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

/** "" = no date; otherwise a real calendar date. */
const optionalDate = z
  .string()
  .trim()
  .refine((s) => s === "" || isRealDate(s), "invalid")
  .transform((s) => (s === "" ? null : s));

/**
 * Title, category and who sees it (the edit form). Whether the category is
 * one of the building's is checked by the action.
 */
export const documentSchema = z.object({
  title: z.string().trim().min(1, "required").max(TITLE_MAX, "tooLong"),
  category: z.string("invalid").trim().min(1, "invalid").max(40, "invalid"),
  visibility: z.enum(DOCUMENT_VISIBILITIES, "invalid"),
});

/** One edition: its date and a note (the file comes separately). */
export const versionSchema = z.object({
  documentDate: optionalDate,
  note: z
    .string()
    .trim()
    .max(NOTE_MAX, "tooLong")
    .transform((s) => (s === "" ? null : s)),
});

/** A new document: the fields of both forms. */
export const newDocumentSchema = documentSchema.extend(versionSchema.shape);

export type DocumentInput = z.input<typeof documentSchema>;
export type DocumentValues = z.output<typeof documentSchema>;
export type VersionInput = z.input<typeof versionSchema>;
export type VersionValues = z.output<typeof versionSchema>;

/**
 * Which documents a person may read: the board all, owners (and residents
 * with `documents.owners`) also those for owners, everybody else of the
 * building those for residents. null = no documents at all.
 */
export function readableVisibilities(
  access: BuildingAccess,
): DocumentVisibility[] | null {
  if (can(access, "documents.manage")) return [...DOCUMENT_VISIBILITIES];
  if (can(access, "documents.readOwners")) return ["residents", "owners"];
  if (can(access, "documents.read")) return ["residents"];
  return null;
}

/** File types a document may have, recognized by their content. */
const FILE_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
} as const;

/** For the file input's `accept`. */
export const DOCUMENT_ACCEPT = Object.entries(FILE_TYPES)
  .flatMap(([ext, mime]) => [`.${ext}`, mime])
  .join(",");

const startsWith = (bytes: Uint8Array, magic: number[]) =>
  magic.every((b, i) => bytes[i] === b);

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/**
 * The type of an uploaded file from its first bytes; for office formats
 * (zip or OLE containers) the extension tells which one. null = not
 * accepted. The browser's type is never trusted: what we serve inline
 * must really be a PDF.
 */
export function detectDocumentType(
  bytes: Uint8Array,
  fileName: string,
): string | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (startsWith(bytes, PDF)) return FILE_TYPES.pdf;
  if (startsWith(bytes, ZIP) && ["docx", "xlsx", "odt", "ods"].includes(ext))
    return FILE_TYPES[ext as "docx" | "xlsx" | "odt" | "ods"];
  if (startsWith(bytes, OLE) && ["doc", "xls"].includes(ext))
    return FILE_TYPES[ext as "doc" | "xls"];
  return null;
}

/** PDFs open in the browser; other files are downloaded. */
export const opensInBrowser = (mime: string) => mime === FILE_TYPES.pdf;

/** Short type name for the list ("PDF", "DOCX"). */
export function fileTypeLabel(mime: string): string {
  const entry = Object.entries(FILE_TYPES).find(([, m]) => m === mime);
  return entry ? entry[0].toUpperCase() : "";
}

/** The uploaded name without a path or control characters. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";

  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return clean.slice(-200) || "document";
}

/**
 * Content-Disposition with the original name: an ASCII fallback plus the
 * UTF-8 name (RFC 6266), so "Põhikiri.pdf" keeps its letters.
 */
export function contentDisposition(
  name: string,
  type: "inline" | "attachment",
): string {
  const ascii = name
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii || "document"}"; filename*=UTF-8''${encoded}`;
}
