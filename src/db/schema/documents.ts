import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { buildings } from "./buildings";
import { documentVisibilityEnum } from "./enums";
import { users } from "./users";

/**
 * Uploaded files (src/server/storage.ts). The bytes live on disk under
 * STORAGE_DIR at `storageKey`; this row is what the app knows about them.
 * `mime` is detected from the content, not taken from the browser.
 */
export const files = pgTable(
  "files",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    storageKey: text().notNull().unique(),
    originalName: text().notNull(),
    mime: text().notNull(),
    sizeBytes: integer().notNull(),
    /** Hex SHA-256 of the content. */
    sha256: text().notNull(),
    uploadedBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.buildingId),
    check("files_size_positive", sql`${t.sizeBytes} > 0`),
  ],
);

/**
 * Documents of a building (src/server/documents.ts): statutes, house rules,
 * minutes… The file is in `document_versions`: a new edition adds a version,
 * the old ones stay as history. The newest version is the current one.
 */
export const documents = pgTable(
  "documents",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    title: text().notNull(),
    /** A code from DOCUMENT_CATEGORIES (src/lib/documents.ts). */
    category: text().notNull(),
    visibility: documentVisibilityEnum().notNull().default("residents"),
    createdBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    updatedBy: text().references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    index().on(t.buildingId, t.category),
    check("documents_title_not_empty", sql`btrim(${t.title}) <> ''`),
    check("documents_category_not_empty", sql`btrim(${t.category}) <> ''`),
  ],
);

/** One edition of a document with its file. */
export const documentVersions = pgTable(
  "document_versions",
  {
    id: uuid().primaryKey().defaultRandom(),
    documentId: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    /** Deleted together with the document (src/server/documents.ts);
     * "no action" (not restrict) lets a building delete cascade through. */
    fileId: uuid()
      .notNull()
      .unique()
      .references(() => files.id),
    /** Date of the edition (adopted, signed); null = not known. */
    documentDate: date({ mode: "string" }),
    /** What changed, e.g. "adopted by the general meeting". */
    note: text(),
    uploadedBy: text().references(() => users.id, { onDelete: "set null" }),
    /** The newest is the current version: clock_timestamp(), not now(), so
     * versions added in one transaction are still ordered. */
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (t) => [index().on(t.documentId, t.createdAt)],
);
