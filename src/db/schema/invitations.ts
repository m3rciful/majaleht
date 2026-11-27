import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { apartments, buildings } from "./buildings";
import {
  buildingRoleEnum,
  invitationKindEnum,
  memberRelationEnum,
} from "./enums";
import { users } from "./users";

/**
 * Invitations by e-mail (registration is closed). The link carries a random
 * token; only its SHA-256 hash is stored. Accepting creates the user if
 * needed and the role or apartment membership (src/server/invitations.ts).
 */
export const invitations = pgTable(
  "invitations",
  {
    id: uuid().primaryKey().defaultRandom(),
    buildingId: uuid()
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    email: text().notNull(),
    kind: invitationKindEnum().notNull(),
    /** kind = building_role */
    role: buildingRoleEnum(),
    /** kind = apartment_member */
    relation: memberRelationEnum(),
    apartmentId: uuid().references(() => apartments.id, {
      onDelete: "cascade",
    }),
    /** Owner invitations: becomes the apartment's voting representative. */
    makeRepresentative: boolean().notNull().default(false),
    tokenHash: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    acceptedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    invitedBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.buildingId),
    index().on(t.email),
    check(
      "invitations_target",
      sql`(${t.kind} = 'building_role' and ${t.role} is not null and ${t.relation} is null and ${t.apartmentId} is null)
        or (${t.kind} = 'apartment_member' and ${t.role} is null and ${t.relation} is not null and ${t.apartmentId} is not null)`,
    ),
    check(
      "invitations_representative_is_owner",
      sql`not ${t.makeRepresentative} or ${t.relation} = 'owner'`,
    ),
  ],
);
