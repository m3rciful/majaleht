import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { apartments, buildings } from "./buildings";
import { files } from "./documents";
import { faultStatusEnum } from "./enums";
import { users } from "./users";

/**
 * Fault reports (src/server/faults.ts). `apartmentId` null = common areas
 * (staircase, basement, roof…): everybody in the building sees those;
 * a report about an apartment only its people, the reporter and the board.
 * `category` is a code or a name from the building's rules
 * (`faultCategories`).
 */
export const faultReports = pgTable(
  "fault_reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    apartmentId: uuid(),
    title: text().notNull(),
    description: text().notNull(),
    category: text().notNull(),
    /** Where exactly, e.g. "staircase 2, 4th floor". */
    locationNote: text(),
    status: faultStatusEnum().notNull().default("new"),
    reporterId: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    // The apartment must belong to the same building
    foreignKey({
      name: "fault_reports_apartment_same_building_fk",
      columns: [t.apartmentId, t.buildingId],
      foreignColumns: [apartments.id, apartments.buildingId],
    }).onDelete("cascade"),
    index().on(t.buildingId, t.status, t.createdAt),
    index().on(t.apartmentId),
    check("fault_reports_title_not_empty", sql`btrim(${t.title}) <> ''`),
    check(
      "fault_reports_description_not_empty",
      sql`btrim(${t.description}) <> ''`,
    ),
    check("fault_reports_category_not_empty", sql`btrim(${t.category}) <> ''`),
  ],
);

/**
 * The history of a report: comments and status changes. A status change
 * has `statusTo` (and maybe a note in `body`); a comment only `body`.
 */
export const faultReportComments = pgTable(
  "fault_report_comments",
  {
    id: uuid().primaryKey().defaultRandom(),
    reportId: uuid()
      .notNull()
      .references(() => faultReports.id, { onDelete: "cascade" }),
    authorId: text().references(() => users.id, { onDelete: "set null" }),
    body: text(),
    statusFrom: faultStatusEnum(),
    statusTo: faultStatusEnum(),
    /** clock_timestamp(): entries of one transaction stay in order. */
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (t) => [
    index().on(t.reportId, t.createdAt),
    check(
      "fault_report_comments_not_empty",
      sql`${t.statusTo} is not null or btrim(coalesce(${t.body}, '')) <> ''`,
    ),
  ],
);

/** Photos of a report (EXIF removed and resized on upload). */
export const faultReportPhotos = pgTable(
  "fault_report_photos",
  {
    id: uuid().primaryKey().defaultRandom(),
    reportId: uuid()
      .notNull()
      .references(() => faultReports.id, { onDelete: "cascade" }),
    /** Deleted together with the report (src/server/faults.ts). */
    fileId: uuid()
      .notNull()
      .unique()
      .references(() => files.id),
    /** Order in which they were uploaded. */
    position: integer().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
  },
  (t) => [index().on(t.reportId, t.position)],
);
