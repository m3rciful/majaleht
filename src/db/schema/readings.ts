import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { apartments } from "./buildings";
import { readingChannelEnum } from "./enums";
import { meters } from "./meters";
import { users } from "./users";

/**
 * One submission of an apartment for a month: the same as one paper form.
 * Residents submit for the current month until the deadline; the board
 * enters paper forms and corrects at any time (src/server/readings.ts).
 */
export const readingSubmissions = pgTable(
  "reading_submissions",
  {
    id: uuid().primaryKey().defaultRandom(),
    apartmentId: uuid()
      .notNull()
      .references(() => apartments.id, { onDelete: "cascade" }),
    /** "2026-11" */
    period: text().notNull(),
    channel: readingChannelEnum().notNull(),
    /** Date of the readings ("Andmed seisuga"): the form's date for paper. */
    readingDate: date({ mode: "string" }).notNull(),
    submittedBy: text().references(() => users.id, { onDelete: "set null" }),
    submittedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    updatedBy: text().references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    unique().on(t.apartmentId, t.period),
    check(
      "reading_submissions_period_format",
      sql`${t.period} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
  ],
);

/** One meter's value in a submission. The meter is of the same apartment. */
export const meterReadings = pgTable(
  "meter_readings",
  {
    id: uuid().primaryKey().defaultRandom(),
    submissionId: uuid()
      .notNull()
      .references(() => readingSubmissions.id, { onDelete: "cascade" }),
    meterId: uuid()
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    value: numeric({ precision: 12, scale: 3, mode: "number" }).notNull(),
    /** The board changed a value someone else had given. */
    correctedBy: text().references(() => users.id, { onDelete: "set null" }),
    correctedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    unique().on(t.submissionId, t.meterId),
    index().on(t.meterId),
    check("meter_readings_value_not_negative", sql`${t.value} >= 0`),
  ],
);
