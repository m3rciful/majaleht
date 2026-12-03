import { pgEnum } from "drizzle-orm/pg-core";

// Value lists are exported as constants too: zod schemas and UI code reuse
// them, so a new value is added in one place.

// Order here is the database enum order; the UI order (en, et, ru) and the
// default are in src/i18n/routing.ts. A test keeps both lists in sync.
export const LOCALES = ["et", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const localeEnum = pgEnum("locale", LOCALES);

export const HEATING_TYPES = ["central", "local", "other"] as const;
export type HeatingType = (typeof HEATING_TYPES)[number];
export const heatingTypeEnum = pgEnum("heating_type", HEATING_TYPES);

/** How a building was added: by hand or from the registries (EHR, RIK). */
export const BUILDING_SOURCES = ["manual", "registry"] as const;
export const buildingSourceEnum = pgEnum("building_source", BUILDING_SOURCES);

/** Outside services a building keeps an account for (`building_credentials`). */
export const CREDENTIAL_PROVIDERS = ["rik"] as const;
export type CredentialProvider = (typeof CREDENTIAL_PROVIDERS)[number];
export const credentialProviderEnum = pgEnum(
  "credential_provider",
  CREDENTIAL_PROVIDERS,
);

/** Roles inside one building. Owners and residents are apartment members. */
export const BUILDING_ROLES = [
  "chairman",
  "board_member",
  "accountant",
] as const;
export type BuildingRole = (typeof BUILDING_ROLES)[number];
export const buildingRoleEnum = pgEnum("building_role", BUILDING_ROLES);

/** `vacant`: nobody lives there; skipped in "not submitted" lists and reminders. */
export const APARTMENT_STATUSES = ["active", "vacant"] as const;
export type ApartmentStatus = (typeof APARTMENT_STATUSES)[number];
export const apartmentStatusEnum = pgEnum(
  "apartment_status",
  APARTMENT_STATUSES,
);

export const MEMBER_RELATIONS = ["owner", "resident"] as const;
export type MemberRelation = (typeof MEMBER_RELATIONS)[number];
export const memberRelationEnum = pgEnum("member_relation", MEMBER_RELATIONS);

/** Permissions an owner can give to a resident (docs/data-model.md). */
export const MEMBER_PERMISSIONS = [
  "readings.submit",
  "faults.create",
  "documents.owners",
  "members.invite",
  "billing.view",
  "votes.cast",
] as const;
export type MemberPermission = (typeof MEMBER_PERMISSIONS)[number];
export const memberPermissionEnum = pgEnum(
  "member_permission",
  MEMBER_PERMISSIONS,
);

export const METER_TYPES = [
  "cold_water",
  "hot_water",
  "gas",
  "heat",
  "electricity",
] as const;
export type MeterType = (typeof METER_TYPES)[number];
export const meterTypeEnum = pgEnum("meter_type", METER_TYPES);

export const METER_LOCATIONS = ["kitchen", "bathroom", "other"] as const;
export type MeterLocation = (typeof METER_LOCATIONS)[number];
export const meterLocationEnum = pgEnum("meter_location", METER_LOCATIONS);

/** An invitation into the board/accountant role or into an apartment. */
export const INVITATION_KINDS = ["building_role", "apartment_member"] as const;
export type InvitationKind = (typeof INVITATION_KINDS)[number];
export const invitationKindEnum = pgEnum("invitation_kind", INVITATION_KINDS);

/**
 * How readings reached the app: by a resident, a paper form the board typed
 * in, or a file the board imported (old readings, the accountant's files).
 */
export const READING_CHANNELS = ["app", "paper", "import"] as const;
export type ReadingChannel = (typeof READING_CHANNELS)[number];
export const readingChannelEnum = pgEnum("reading_channel", READING_CHANNELS);

/**
 * Who sees a document: everybody of the building, owners (and residents
 * given `documents.owners`), or only the board.
 */
export const DOCUMENT_VISIBILITIES = ["residents", "owners", "board"] as const;
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];
export const documentVisibilityEnum = pgEnum(
  "document_visibility",
  DOCUMENT_VISIBILITIES,
);

/** Status of a fault report; the board changes it. */
export const FAULT_STATUSES = [
  "new",
  "in_progress",
  "resolved",
  "rejected",
] as const;
export type FaultStatus = (typeof FAULT_STATUSES)[number];
export const faultStatusEnum = pgEnum("fault_status", FAULT_STATUSES);

/** E-mails a user can turn off in the profile (`notification_preferences`). */
export const NOTIFICATION_KINDS = [
  "announcement",
  "fault_new",
  "fault_status",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export const notificationKindEnum = pgEnum(
  "notification_kind",
  NOTIFICATION_KINDS,
);
