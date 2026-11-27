import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { apartments } from "./buildings";
import { memberPermissionEnum, memberRelationEnum } from "./enums";
import { users } from "./users";

/**
 * Owners and residents of an apartment. Rows are never deleted when someone
 * moves out: `valid_to` is set, so the history stays.
 */
export const apartmentMembers = pgTable(
  "apartment_members",
  {
    id: uuid().primaryKey().defaultRandom(),
    apartmentId: uuid()
      .notNull()
      .references(() => apartments.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    relation: memberRelationEnum().notNull(),
    /** The owner who casts the apartment's vote (KrtS § 15(3), § 22(1)). */
    isVotingRepresentative: boolean().notNull().default(false),
    validFrom: date({ mode: "string" })
      .notNull()
      .default(sql`current_date`),
    validTo: date({ mode: "string" }),
    addedBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.userId),
    // A person is an active member of an apartment at most once
    uniqueIndex("apartment_members_one_active")
      .on(t.apartmentId, t.userId)
      .where(sql`${t.validTo} is null`),
    // At most one active voting representative per apartment
    uniqueIndex("apartment_members_one_representative")
      .on(t.apartmentId)
      .where(sql`${t.isVotingRepresentative} and ${t.validTo} is null`),
    check(
      "apartment_members_representative_is_owner",
      sql`not ${t.isVotingRepresentative} or ${t.relation} = 'owner'`,
    ),
    check(
      "apartment_members_valid_range",
      sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`,
    ),
  ],
);

/**
 * Extra permissions an owner gave to a member. Defaults for residents come
 * from `building_rules.resident_default_permissions` and are not stored here.
 */
export const memberPermissions = pgTable(
  "member_permissions",
  {
    memberId: uuid()
      .notNull()
      .references(() => apartmentMembers.id, { onDelete: "cascade" }),
    permission: memberPermissionEnum().notNull(),
    grantedBy: text().references(() => users.id, { onDelete: "set null" }),
    grantedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.permission] })],
);
