// Building rules: everything that depends on a KÜ's statutes or house rules
// (docs/data-model.md, "Правила дома"). Stored as jsonb in building_rules;
// every field has a safe default, so adding a parameter needs no migration
// and old buildings keep working.
import { z } from "zod";
import {
  MEMBER_PERMISSIONS,
  METER_LOCATIONS,
  METER_TYPES,
} from "@/db/schema/enums";

const VOTING_RULES = [
  "per_apartment",
  "per_owner",
  "by_share",
  "custom",
] as const;

const DEFAULT_FAULT_CATEGORIES = [
  "plumbing",
  "electrical",
  "heating",
  "cleaning",
  "other",
] as const;

const meterTemplateItem = z.object({
  type: z.enum(METER_TYPES),
  location: z.enum(METER_LOCATIONS).nullable().default(null),
});

export const buildingRulesSchema = z.object({
  /** KrtS § 22(1): one vote per apartment unless the statutes say otherwise. */
  votingRule: z.enum(VOTING_RULES).default("per_apartment"),
  /** KrtS § 22(5): how many owners one person may represent; null = no limit. */
  maxRepresentedOwners: z.number().int().positive().nullable().default(null),
  readingsDeadlineDay: z.number().int().min(1).max(31).default(28),
  readingsReminderDaysBefore: z.number().int().min(0).max(27).default(3),
  /** Meters created in every new apartment. */
  meterTemplate: z.array(meterTemplateItem).default([
    { type: "cold_water", location: "bathroom" },
    { type: "hot_water", location: "bathroom" },
    { type: "gas", location: "kitchen" },
  ]),
  residentDefaultPermissions: z
    .array(z.enum(MEMBER_PERMISSIONS))
    .default(["readings.submit", "faults.create"]),
  /** Category codes; "elevator" is added by the wizard if the building has one. */
  faultCategories: z
    .array(z.string().min(1))
    .default([...DEFAULT_FAULT_CATEGORIES]),
  /** Document (statutes) the parameters are taken from. */
  rulesSourceDocumentId: z.uuid().nullable().default(null),
});

export type BuildingRules = z.infer<typeof buildingRulesSchema>;

/** Reads rules from the database value, filling in defaults. */
export function parseBuildingRules(value: unknown): BuildingRules {
  return buildingRulesSchema.parse(value ?? {});
}

/** Rules of a new building: all defaults. */
export const defaultBuildingRules = (): BuildingRules =>
  buildingRulesSchema.parse({});
