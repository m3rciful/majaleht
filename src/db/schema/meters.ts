import {
  boolean,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { apartments } from "./buildings";
import { meterLocationEnum, meterTypeEnum } from "./enums";

/**
 * Meters in an apartment. Created from the building's meter template;
 * a replaced meter is deactivated, not deleted (old readings refer to it).
 */
export const meters = pgTable(
  "meters",
  {
    id: uuid().primaryKey().defaultRandom(),
    apartmentId: uuid()
      .notNull()
      .references(() => apartments.id, { onDelete: "cascade" }),
    type: meterTypeEnum().notNull(),
    location: meterLocationEnum(),
    serialNumber: text(),
    /** Next verification date (taatlus). */
    verificationDue: date({ mode: "string" }),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.apartmentId)],
);
