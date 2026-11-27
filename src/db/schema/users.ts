import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { localeEnum } from "./enums";

/**
 * People who can log in. The first block of columns is the Better Auth user
 * model (text ids, emailVerified, image); the rest are our own fields.
 * Sessions, accounts and verifications are added together with Better Auth.
 */
export const users = pgTable("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),

  phone: text(),
  locale: localeEnum().notNull().default("et"),
  isSystemAdmin: boolean().notNull().default(false),
  isActive: boolean().notNull().default(true),
});
