import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  boolean,
} from "drizzle-orm/pg-core";
import type { ApartmentSlot } from "@/lib/building/layout";
import {
  apartmentStatusEnum,
  buildingRoleEnum,
  buildingSourceEnum,
  credentialProviderEnum,
  heatingTypeEnum,
} from "./enums";
import { users } from "./users";

export const buildings = pgTable("buildings", {
  id: uuid().primaryKey().defaultRandom(),
  kuName: text().notNull(),
  kuRegCode: text(),
  address: text().notNull(),
  ehrCode: text(),
  builtYear: integer(),
  floors: integer(),
  hasElevator: boolean(),
  heatingType: heatingTypeEnum(),
  energyClass: text(),
  totalApartmentAreaM2: numeric("total_apartment_area_m2", {
    precision: 10,
    scale: 2,
    mode: "number",
  }),
  source: buildingSourceEnum().notNull().default("manual"),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * Per-building parameters that depend on the KÜ's statutes and house rules.
 * Stored as jsonb and validated by `buildingRulesSchema`
 * (src/lib/building/rules.ts): new parameters get a default there and need
 * no migration.
 */
export const buildingRules = pgTable("building_rules", {
  buildingId: uuid()
    .primaryKey()
    .references(() => buildings.id, { onDelete: "cascade" }),
  rules: jsonb().notNull().default({}),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  updatedBy: text().references(() => users.id, { onDelete: "set null" }),
});

/**
 * Accounts of the KÜ at outside services, e.g. the Äriregister XML API
 * (the contract with RIK is the KÜ's). The secret is encrypted
 * (src/server/secrets.ts) and never shown again.
 */
export const buildingCredentials = pgTable(
  "building_credentials",
  {
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    provider: credentialProviderEnum().notNull(),
    login: text().notNull(),
    secretEncrypted: text().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: text().references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [primaryKey({ columns: [t.buildingId, t.provider] })],
);

export const staircases = pgTable(
  "staircases",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    number: integer().notNull(),
    floors: integer().notNull(),
    /** Typical floor, apartments left to right. Length = apartments per floor. */
    floorLayout: jsonb().$type<ApartmentSlot[]>().notNull(),
    /** Floors with another layout, e.g. `{"1": []}` for a shop on floor 1. */
    floorOverrides: jsonb().$type<Record<string, ApartmentSlot[]>>(),
    firstApartmentNumber: integer().notNull(),
  },
  (t) => [
    unique().on(t.buildingId, t.number),
    // Target of the composite FK from apartments (same building guaranteed)
    unique().on(t.id, t.buildingId),
    check("staircases_floors_positive", sql`${t.floors} > 0`),
  ],
);

export const apartments = pgTable(
  "apartments",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    staircaseId: uuid().notNull(),
    /** Text: numbers like "12a" exist. */
    number: text().notNull(),
    floor: integer().notNull(),
    rooms: integer(),
    /** Order on the floor, left to right (for the building facade). */
    position: integer(),
    areaM2: numeric("area_m2", { precision: 8, scale: 2, mode: "number" }),
    /** Share in common property (kaasomandi osa), e.g. 523/40000. */
    shareNumerator: integer(),
    shareDenominator: integer(),
    /** Manual vote count; null = computed from `voting_rule`. */
    voteWeight: numeric({ precision: 6, scale: 2, mode: "number" }),
    status: apartmentStatusEnum().notNull().default("active"),
    statusChangedAt: timestamp({ withTimezone: true }),
    statusChangedBy: text().references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    unique().on(t.buildingId, t.number),
    // Target of composite foreign keys (an apartment of the same building)
    unique().on(t.id, t.buildingId),
    // The staircase must belong to the same building as the apartment
    // Explicit name: the generated one exceeds Postgres' 63-character limit
    foreignKey({
      name: "apartments_staircase_same_building_fk",
      columns: [t.staircaseId, t.buildingId],
      foreignColumns: [staircases.id, staircases.buildingId],
    }).onDelete("cascade"),
    index().on(t.staircaseId),
    check(
      "apartments_share_complete",
      sql`(${t.shareNumerator} is null) = (${t.shareDenominator} is null)`,
    ),
    check(
      "apartments_share_valid",
      sql`${t.shareDenominator} is null or (${t.shareDenominator} > 0 and ${t.shareNumerator} >= 0)`,
    ),
  ],
);

export const buildingRoles = pgTable(
  "building_roles",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: buildingRoleEnum().notNull(),
    assignedBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.buildingId, t.userId, t.role),
    index().on(t.userId),
    // One chairman per building
    uniqueIndex("building_roles_one_chairman")
      .on(t.buildingId)
      .where(sql`${t.role} = 'chairman'`),
  ],
);
