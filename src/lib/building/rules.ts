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
import { DOCUMENT_CATEGORIES } from "@/lib/documents";

export const VOTING_RULES = [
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
  /** Codes from DOCUMENT_CATEGORIES and the building's own names, in order. */
  documentCategories: z
    .array(z.string().min(1))
    .default([...DOCUMENT_CATEGORIES]),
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

/** Category codes the app translates; other categories are names as typed. */
export const FAULT_CATEGORY_CODES = [
  "plumbing",
  "electrical",
  "heating",
  "cleaning",
  "elevator",
  "other",
] as const;

/** Whole numbers typed in a form: "" → null. */
const typedInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : /^\d+$/.test(s) ? Number(s) : NaN))
    .refine((n) => n === null || (n >= min && n <= max), "invalid");

/** A list of categories typed by the board: codes or own names. */
const categoryList = z
  .array(z.string().trim().min(1).max(40))
  .min(1, "empty")
  .max(20)
  .refine(
    (list) => new Set(list.map((c) => c.toLowerCase())).size === list.length,
    "duplicate",
  );

/**
 * What the board edits on the rules page (strings as typed). Parameters not
 * listed here (meter template) keep their stored values. The action checks
 * that the source document belongs to the building.
 */
export const rulesEditSchema = z.object({
  votingRule: z.enum(VOTING_RULES),
  maxRepresentedOwners: typedInt(1, 1000),
  readingsDeadlineDay: typedInt(1, 31).refine((n) => n !== null, "invalid"),
  readingsReminderDaysBefore: typedInt(0, 27).refine(
    (n) => n !== null,
    "invalid",
  ),
  residentDefaultPermissions: z.array(z.enum(MEMBER_PERMISSIONS)),
  faultCategories: categoryList,
  documentCategories: categoryList,
  rulesSourceDocumentId: z.uuid("invalid").nullable(),
});

export type RulesEditInput = z.input<typeof rulesEditSchema>;
type RulesEdit = z.output<typeof rulesEditSchema>;

/** Stored rules with the edit applied; checked against the full schema. */
export function applyRulesEdit(
  current: BuildingRules,
  edit: RulesEdit,
): BuildingRules {
  return buildingRulesSchema.parse({
    ...current,
    ...edit,
    readingsDeadlineDay: edit.readingsDeadlineDay!,
    readingsReminderDaysBefore: edit.readingsReminderDaysBefore!,
    residentDefaultPermissions: [...new Set(edit.residentDefaultPermissions)],
  });
}
