import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { buildings, staircases } from "./buildings";
import { users } from "./users";

/**
 * Announcements of the board (src/server/announcements.ts). Body is Markdown
 * (rendered without raw HTML). `staircaseId` null = the whole building.
 * `visibleUntil` null = shown until deleted; otherwise residents stop seeing
 * it after that day (building's local date), the board still sees it.
 */
export const announcements = pgTable(
  "announcements",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    staircaseId: uuid(),
    title: text().notNull(),
    body: text().notNull(),
    isPinned: boolean().notNull().default(false),
    /** Last day it is shown to residents (inclusive). */
    visibleUntil: date({ mode: "string" }),
    authorId: text().references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    updatedBy: text().references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    // The staircase must belong to the same building
    foreignKey({
      name: "announcements_staircase_same_building_fk",
      columns: [t.staircaseId, t.buildingId],
      foreignColumns: [staircases.id, staircases.buildingId],
    }).onDelete("cascade"),
    index().on(t.buildingId, t.publishedAt),
    check("announcements_title_not_empty", sql`btrim(${t.title}) <> ''`),
    check("announcements_body_not_empty", sql`btrim(${t.body}) <> ''`),
  ],
);
