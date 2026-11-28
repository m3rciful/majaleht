"use client";

import {
  Button,
  Checkbox,
  CheckboxGroup,
  Description,
  FieldError,
  Input,
  Label,
  ListBox,
  Radio,
  RadioGroup,
  Select,
  TextField,
} from "@heroui/react";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useRef, useState, useTransition } from "react";
import { METER_TYPES, type MeterType } from "@/db/schema/enums";
import { useRouter } from "@/i18n/navigation";
import { buildingStaircases } from "@/lib/building/wizard";
import { createBuilding } from "@/server/actions/buildings";
import { FacadePreview } from "./facade-preview";
import { RegistryLookup } from "./registry-lookup";
import {
  applyRegistryDraft,
  initialWizardState,
  invalidPaths,
  nextSectionId,
  STEPS,
  toWizardInput,
  type Step,
  type WizardState,
} from "./wizard-state";

export function BuildingWizard() {
  const t = useTranslations("Wizard");
  const format = useFormatter();
  const router = useRouter();
  const [state, setState] = useState<WizardState>(initialWizardState);
  const [stepIndex, setStepIndex] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [createError, setCreateError] = useState(false);
  const [pending, startTransition] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const step: Step = STEPS[stepIndex]!;
  const errors = showErrors ? invalidPaths(state, [step]) : [];
  const hasError = (path: string) =>
    errors.some((e) => e === path || e.startsWith(`${path}.`));

  const preview = useMemo(
    () =>
      step === "preview" ? buildingStaircases(toWizardInput(state)) : null,
    [step, state],
  );

  const goTo = (index: number) => {
    setStepIndex(index);
    setShowErrors(false);
    // Move focus to the new step's heading (screen readers, keyboard)
    requestAnimationFrame(() => headingRef.current?.focus());
  };
  const next = () => {
    if (invalidPaths(state, [step]).length > 0) return setShowErrors(true);
    goTo(stepIndex + 1);
  };
  const create = () =>
    startTransition(async () => {
      const result = await createBuilding(toWizardInput(state));
      if (result.ok) router.push("/");
      else setCreateError(true);
    });

  const update = <K extends keyof WizardState>(key: K, value: WizardState[K]) =>
    setState((s) => ({ ...s, [key]: value }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted">
          {t("stepOf", { step: stepIndex + 1, total: STEPS.length })}
        </p>
      </div>

      <section aria-labelledby="wizard-step" className="flex flex-col gap-5">
        <h2
          id="wizard-step"
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          {t(`steps.${step}`)}
        </h2>

        {step === "info" && (
          <>
            <RegistryLookup
              onApply={(draft, ku) => {
                setState((s) => applyRegistryDraft(s, draft, ku));
                setShowErrors(false);
              }}
            />
            <Field
              label={t("kuName")}
              value={state.info.kuName}
              invalid={hasError("building.kuName")}
              error={t("invalidValue")}
              onChange={(v) => update("info", { ...state.info, kuName: v })}
              isRequired
            />
            <Field
              label={t("kuRegCode")}
              value={state.info.kuRegCode}
              invalid={hasError("building.kuRegCode")}
              error={t("invalidValue")}
              inputMode="numeric"
              onChange={(v) => update("info", { ...state.info, kuRegCode: v })}
            />
            <Field
              label={t("address")}
              value={state.info.address}
              invalid={hasError("building.address")}
              error={t("invalidValue")}
              onChange={(v) => update("info", { ...state.info, address: v })}
              isRequired
            />
            <Field
              label={t("builtYear")}
              value={state.info.builtYear}
              invalid={hasError("building.builtYear")}
              error={t("invalidValue")}
              inputMode="numeric"
              onChange={(v) => update("info", { ...state.info, builtYear: v })}
            />
            <Checkbox
              isSelected={state.info.hasElevator}
              onChange={(v) =>
                update("info", { ...state.info, hasElevator: v })
              }
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <Label>{t("hasElevator")}</Label>
              </Checkbox.Content>
            </Checkbox>
            <RadioGroup
              value={state.info.heatingType || "unknown"}
              onChange={(v) =>
                update("info", {
                  ...state.info,
                  heatingType:
                    v === "unknown"
                      ? ""
                      : (v as WizardState["info"]["heatingType"]),
                })
              }
            >
              <Label>{t("heating")}</Label>
              {(["unknown", "central", "local", "other"] as const).map((v) => (
                <Choice key={v} value={v} label={t(`heatingTypes.${v}`)} />
              ))}
            </RadioGroup>
          </>
        )}

        {step === "sections" && (
          <>
            <p className="text-muted">{t("sectionsIntro")}</p>
            {state.sections.map((section, i) => (
              <fieldset
                key={section.id}
                className="flex flex-col gap-3 rounded-xl border border-border p-4"
              >
                <legend className="px-1 font-medium">
                  {t("section", { id: section.id })}
                </legend>
                <SectionUsage
                  staircases={state.staircases.flatMap((s, j) =>
                    s.section === section.id ? [String(j + 1)] : [],
                  )}
                  format={format}
                  t={t}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label={t("floors")}
                    value={section.floors}
                    inputMode="numeric"
                    invalid={hasError(`sections.${i}.floors`)}
                    error={t("invalidValue")}
                    onChange={(v) =>
                      update(
                        "sections",
                        state.sections.map((s, j) =>
                          j === i ? { ...s, floors: v } : s,
                        ),
                      )
                    }
                  />
                  <Field
                    label={t("perFloor")}
                    value={section.perFloor}
                    inputMode="numeric"
                    invalid={hasError(`sections.${i}.apartmentsPerFloor`)}
                    error={t("invalidValue")}
                    onChange={(v) =>
                      update(
                        "sections",
                        state.sections.map((s, j) =>
                          j === i ? { ...s, perFloor: v } : s,
                        ),
                      )
                    }
                  />
                </div>
                {state.sections.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() =>
                      update(
                        "sections",
                        state.sections.filter((_, j) => j !== i),
                      )
                    }
                  >
                    {t("remove")}
                  </Button>
                )}
              </fieldset>
            ))}
            {nextSectionId(state) && (
              <Button
                variant="secondary"
                onPress={() => {
                  const id = nextSectionId(state)!;
                  update("sections", [
                    ...state.sections,
                    { id, floors: "5", perFloor: "2" },
                  ]);
                }}
              >
                {t("addSection")}
              </Button>
            )}
          </>
        )}

        {step === "staircases" && (
          <>
            <p className="text-muted">{t("staircasesIntro")}</p>
            {state.staircases.map((staircase, i) => (
              <fieldset
                key={i}
                className="flex flex-col gap-3 rounded-xl border border-border p-4"
              >
                <legend className="px-1 font-medium">
                  {t("staircase", { number: i + 1 })}
                </legend>
                <Select
                  value={staircase.section}
                  isInvalid={hasError(`staircases.${i}.section`)}
                  onChange={(key) =>
                    update(
                      "staircases",
                      state.staircases.map((s, j) =>
                        j === i
                          ? { ...s, section: key as typeof s.section }
                          : s,
                      ),
                    )
                  }
                >
                  <Label>{t("sectionOf")}</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {state.sections.map((s) => (
                        <ListBox.Item
                          key={s.id}
                          id={s.id}
                          textValue={t("section", { id: s.id })}
                        >
                          {t("section", { id: s.id })} · {s.floors} ×{" "}
                          {s.perFloor}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                  <FieldError>{t("invalidValue")}</FieldError>
                </Select>
                <Field
                  label={t("emptyFloors")}
                  description={t("emptyFloorsHint")}
                  value={staircase.emptyFloors}
                  invalid={hasError(`staircases.${i}.emptyFloors`)}
                  error={t("invalidValue")}
                  onChange={(v) =>
                    update(
                      "staircases",
                      state.staircases.map((s, j) =>
                        j === i ? { ...s, emptyFloors: v } : s,
                      ),
                    )
                  }
                />
                {state.staircases.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() =>
                      update(
                        "staircases",
                        state.staircases.filter((_, j) => j !== i),
                      )
                    }
                  >
                    {t("remove")}
                  </Button>
                )}
              </fieldset>
            ))}
            <Button
              variant="secondary"
              onPress={() =>
                update("staircases", [
                  ...state.staircases,
                  {
                    section:
                      state.staircases.at(-1)?.section ?? state.sections[0]!.id,
                    emptyFloors: "",
                  },
                ])
              }
            >
              {t("addStaircase")}
            </Button>
          </>
        )}

        {step === "numbering" && (
          <>
            <RadioGroup
              value={state.numbering.mode}
              onChange={(v) =>
                update("numbering", {
                  ...state.numbering,
                  mode: v as WizardState["numbering"]["mode"],
                })
              }
            >
              <Label>{t("numbering")}</Label>
              <Choice value="continuous" label={t("continuous")} />
              <Choice value="per_staircase" label={t("perStaircase")} />
            </RadioGroup>
            <Field
              label={t("start")}
              value={state.numbering.start}
              inputMode="numeric"
              invalid={hasError("numbering.start")}
              error={t("invalidValue")}
              onChange={(v) =>
                update("numbering", { ...state.numbering, start: v })
              }
            />
            <CheckboxGroup
              value={state.meters}
              onChange={(v) => update("meters", v as MeterType[])}
            >
              <Label>{t("meters")}</Label>
              {METER_TYPES.map((type) => (
                <Checkbox key={type} value={type}>
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    <Label>{t(`meterTypes.${type}`)}</Label>
                  </Checkbox.Content>
                </Checkbox>
              ))}
            </CheckboxGroup>
            <Field
              label={t("expected")}
              value={state.expected}
              inputMode="numeric"
              invalid={hasError("expectedApartments")}
              error={t("invalidValue")}
              onChange={(v) => update("expected", v)}
            />
          </>
        )}

        {step === "preview" && preview && (
          <PreviewStep
            state={state}
            preview={preview}
            onChairmanChange={(v) => update("makeMeChairman", v)}
          />
        )}

        {showErrors && errors.length > 0 && (
          <p role="alert" className="text-sm text-danger">
            {t("fixFields")}
          </p>
        )}
        {createError && (
          <p
            role="alert"
            className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground"
          >
            {t("createError")}
          </p>
        )}
      </section>

      <div className="flex gap-3">
        {stepIndex > 0 && (
          <Button variant="secondary" onPress={() => goTo(stepIndex - 1)}>
            {t("back")}
          </Button>
        )}
        {step === "preview" ? (
          <Button isPending={pending} onPress={create} className="flex-1">
            {t("create")}
          </Button>
        ) : (
          <Button onPress={next} className="flex-1">
            {t("next")}
          </Button>
        )}
      </div>
    </div>
  );
}

function PreviewStep({
  state,
  preview,
  onChairmanChange,
}: {
  state: WizardState;
  preview: ReturnType<typeof buildingStaircases>;
  onChairmanChange: (value: boolean) => void;
}) {
  const t = useTranslations("Wizard");
  const apartments = preview.reduce((n, s) => n + s.apartments.length, 0);
  const expected = Number(state.expected) || null;

  return (
    <>
      <p className="text-muted">{t("previewIntro")}</p>
      <p className="font-medium">
        {t("total", { apartments, staircases: preview.length })}
      </p>
      {expected !== null && expected !== apartments && (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          {t("mismatch", { expected, apartments })}
        </p>
      )}
      <FacadePreview
        staircases={preview}
        showRooms={(state.registry?.apartments.length ?? 0) > 0}
      />
      <Checkbox isSelected={state.makeMeChairman} onChange={onChairmanChange}>
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label>{t("makeMeChairman")}</Label>
        </Checkbox.Content>
      </Checkbox>
    </>
  );
}

function Field({
  label,
  description,
  value,
  onChange,
  invalid,
  error,
  inputMode,
  isRequired,
}: {
  label: string;
  description?: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  error?: string;
  inputMode?: "numeric" | "text";
  isRequired?: boolean;
}) {
  return (
    <TextField
      value={value}
      onChange={onChange}
      isInvalid={invalid}
      isRequired={isRequired}
    >
      <Label>{label}</Label>
      <Input inputMode={inputMode} />
      {description && <Description>{description}</Description>}
      <FieldError>{error}</FieldError>
    </TextField>
  );
}

function Choice({ value, label }: { value: string; label: string }) {
  return (
    <Radio value={value}>
      <Radio.Content>
        <Radio.Control>
          <Radio.Indicator />
        </Radio.Control>
        <Label>{label}</Label>
      </Radio.Content>
    </Radio>
  );
}

/** Which staircases use a section type (they are chosen in the next step). */
function SectionUsage({
  staircases,
  format,
  t,
}: {
  staircases: string[];
  format: ReturnType<typeof useFormatter>;
  t: ReturnType<typeof useTranslations<"Wizard">>;
}) {
  return (
    <p className="text-sm text-muted">
      {t("sectionStaircases", {
        count: staircases.length,
        list: format.list(staircases),
      })}
    </p>
  );
}
