// Form state of the building wizard and its conversion to the validated
// input (src/lib/building/wizard.ts). Text fields keep what the user typed;
// numbers are parsed only here.
import type { MeterType } from "@/db/schema/enums";
import type { RegistryDraft } from "@/lib/building/registry-draft";
import {
  buildingWizardSchema,
  SECTION_IDS,
  type BuildingWizardInput,
} from "@/lib/building/wizard";

type SectionId = (typeof SECTION_IDS)[number];

export type WizardState = {
  info: {
    kuName: string;
    kuRegCode: string;
    address: string;
    builtYear: string;
    hasElevator: boolean;
    heatingType: "" | "central" | "local" | "other";
  };
  sections: { id: SectionId; floors: string; perFloor: string }[];
  staircases: { section: SectionId; emptyFloors: string }[];
  numbering: { mode: "continuous" | "per_staircase"; start: string };
  meters: MeterType[];
  expected: string;
  makeMeChairman: boolean;
  /** Filled from the registries: values the form has no fields for. */
  registry: Pick<
    RegistryDraft,
    "ehrCode" | "floors" | "energyClass" | "apartments"
  > | null;
};

export const STEPS = [
  "info",
  "sections",
  "staircases",
  "numbering",
  "preview",
] as const;
export type Step = (typeof STEPS)[number];

/** Which input paths each step owns (for showing errors per step). */
const STEP_PATHS: Record<Step, string[]> = {
  info: ["building"],
  sections: ["sections"],
  staircases: ["staircases"],
  numbering: ["numbering", "meters", "expectedApartments"],
  preview: [],
};

export const initialWizardState: WizardState = {
  info: {
    kuName: "",
    kuRegCode: "",
    address: "",
    builtYear: "",
    hasElevator: false,
    heatingType: "",
  },
  sections: [{ id: "A", floors: "5", perFloor: "3" }],
  staircases: [{ section: "A", emptyFloors: "" }],
  numbering: { mode: "continuous", start: "1" },
  meters: ["cold_water", "hot_water", "gas"],
  expected: "",
  makeMeChairman: false,
  registry: null,
};

/** "" → null; anything else → number (NaN fails validation). */
const optionalNumber = (value: string) =>
  value.trim() === "" ? null : Number(value);

/** "1, 2" → [1, 2]; "" → []. */
const numberList = (value: string) =>
  value
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number);

export function toWizardInput(state: WizardState): BuildingWizardInput {
  return {
    building: {
      kuName: state.info.kuName,
      kuRegCode: state.info.kuRegCode,
      address: state.info.address,
      builtYear: optionalNumber(state.info.builtYear),
      hasElevator: state.info.hasElevator,
      heatingType: state.info.heatingType || null,
    },
    sections: state.sections.map((s) => ({
      id: s.id,
      floors: Number(s.floors),
      apartmentsPerFloor: Number(s.perFloor),
    })),
    staircases: state.staircases.map((s) => ({
      section: s.section,
      emptyFloors: numberList(s.emptyFloors),
    })),
    numbering: {
      mode: state.numbering.mode,
      start: Number(state.numbering.start),
    },
    meters: state.meters,
    expectedApartments: optionalNumber(state.expected),
    makeMeChairman: state.makeMeChairman,
  };
}

/** Paths with errors ("sections.0.floors"), limited to `steps`. */
export function invalidPaths(state: WizardState, steps: Step[]): string[] {
  const result = buildingWizardSchema.safeParse(toWizardInput(state));
  if (result.success) return [];
  const prefixes = steps.flatMap((s) => STEP_PATHS[s]);
  return result.error.issues
    .map((issue) => issue.path.join("."))
    .filter((path) =>
      prefixes.some((p) => path === p || path.startsWith(`${p}.`)),
    );
}

/** The next free section id (A, B, C, …). */
export function nextSectionId(state: WizardState): SectionId | null {
  const used = new Set(state.sections.map((s) => s.id));
  return SECTION_IDS.find((id) => !used.has(id)) ?? null;
}

const text = (value: number | null) => (value === null ? "" : String(value));

/**
 * The wizard filled from the registries. The structure is replaced only if
 * the draft has one; meters and the chairman choice stay as they are.
 */
export function applyRegistryDraft(
  state: WizardState,
  draft: RegistryDraft,
  ku: { name: string; regCode: string } | null,
): WizardState {
  const { structure } = draft;
  return {
    ...state,
    info: {
      kuName: ku?.name ?? state.info.kuName,
      kuRegCode: ku?.regCode ?? state.info.kuRegCode,
      address: draft.building.address,
      builtYear: text(draft.building.builtYear),
      hasElevator: draft.building.hasElevator,
      heatingType: draft.building.heatingType ?? "",
    },
    ...(structure && {
      sections: structure.sections.map((s) => ({
        id: s.id,
        floors: String(s.floors),
        perFloor: String(s.apartmentsPerFloor),
      })),
      staircases: structure.staircases.map((s) => ({
        section: s.section,
        emptyFloors: s.emptyFloors.join(", "),
      })),
      numbering: {
        mode: structure.numbering.mode,
        start: String(structure.numbering.start ?? 1),
      },
    }),
    expected: text(draft.expectedApartments),
    registry: {
      ehrCode: draft.ehrCode,
      floors: draft.floors,
      energyClass: draft.energyClass,
      apartments: draft.apartments,
    },
  };
}
