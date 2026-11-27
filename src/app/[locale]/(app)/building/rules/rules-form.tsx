"use client";

import {
  Button,
  Checkbox,
  CheckboxGroup,
  Description,
  FieldError,
  Input,
  Label,
  Radio,
  RadioGroup,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { MEMBER_PERMISSIONS, type MemberPermission } from "@/db/schema/enums";
import {
  FAULT_CATEGORY_CODES,
  VOTING_RULES,
  type BuildingRules,
  type RulesEditInput,
} from "@/lib/building/rules";
import { permissionKey } from "@/lib/permissions";
import { updateRulesAction } from "@/server/actions/building-rules";

type TextFieldName =
  "maxRepresentedOwners" | "readingsDeadlineDay" | "readingsReminderDaysBefore";

const isCode = (c: string): c is (typeof FAULT_CATEGORY_CODES)[number] =>
  (FAULT_CATEGORY_CODES as readonly string[]).includes(c);

export function RulesForm({
  buildingId,
  rules,
}: {
  buildingId: string;
  rules: BuildingRules;
}) {
  const t = useTranslations("Rules");
  const permissionName = useTranslations("Permissions");
  const [text, setText] = useState<Record<TextFieldName, string>>({
    maxRepresentedOwners: rules.maxRepresentedOwners?.toString() ?? "",
    readingsDeadlineDay: String(rules.readingsDeadlineDay),
    readingsReminderDaysBefore: String(rules.readingsReminderDaysBefore),
  });
  const [votingRule, setVotingRule] = useState(rules.votingRule);
  const [permissions, setPermissions] = useState<string[]>(
    rules.residentDefaultPermissions,
  );
  const [codes, setCodes] = useState<string[]>(
    rules.faultCategories.filter(isCode),
  );
  const [custom, setCustom] = useState<string[]>(
    rules.faultCategories.filter((c) => !isCode(c)),
  );
  const [newCategory, setNewCategory] = useState("");
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const changed = () => setSaved(false);

  const field = (name: TextFieldName, label: string, description: string) => (
    <TextField
      value={text[name]}
      onChange={(v) => {
        setText({ ...text, [name]: v });
        changed();
      }}
      isInvalid={!!errors[name]}
    >
      <Label>{label}</Label>
      <Input inputMode="numeric" />
      <Description>{description}</Description>
      <FieldError>{t("invalid")}</FieldError>
    </TextField>
  );

  function addCategory() {
    const name = newCategory.trim();
    if (name === "") return;
    setCustom([...custom, name]);
    setNewCategory("");
    changed();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const input: RulesEditInput = {
      ...text,
      votingRule,
      residentDefaultPermissions: permissions as MemberPermission[],
      // Codes in their usual order, then the building's own categories
      faultCategories: [
        ...FAULT_CATEGORY_CODES.filter((c) => codes.includes(c)),
        ...custom,
      ],
    };
    startTransition(async () => {
      const result = await updateRulesAction(buildingId, input);
      if (result.status === "saved") {
        setErrors({});
        setSaved(true);
      } else {
        setErrors(
          Object.fromEntries(result.fields.map((f) => [f.field, f.message])),
        );
      }
    });
  }

  const categoriesError = errors.faultCategories;

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
      <section aria-labelledby="readings" className="flex flex-col gap-4">
        <h2 id="readings" className="text-lg font-semibold">
          {t("readings")}
        </h2>
        {field("readingsDeadlineDay", t("deadlineDay"), t("deadlineDayHint"))}
        {field(
          "readingsReminderDaysBefore",
          t("reminderDays"),
          t("reminderDaysHint"),
        )}
      </section>

      <section aria-labelledby="voting" className="flex flex-col gap-4">
        <h2 id="voting" className="text-lg font-semibold">
          {t("voting")}
        </h2>
        <RadioGroup
          value={votingRule}
          onChange={(v) => {
            setVotingRule(v as BuildingRules["votingRule"]);
            changed();
          }}
        >
          <Label>{t("votingRule")}</Label>
          {VOTING_RULES.map((rule) => (
            <Radio key={rule} value={rule}>
              <Radio.Content>
                <Radio.Control>
                  <Radio.Indicator />
                </Radio.Control>
                <Label>{t(`votingRules.${rule}`)}</Label>
              </Radio.Content>
              <Description>{t(`votingRuleHints.${rule}`)}</Description>
            </Radio>
          ))}
        </RadioGroup>
        {field(
          "maxRepresentedOwners",
          t("maxRepresented"),
          t("maxRepresentedHint"),
        )}
      </section>

      <section aria-labelledby="residents" className="flex flex-col gap-4">
        <h2 id="residents" className="text-lg font-semibold">
          {t("residents")}
        </h2>
        <CheckboxGroup
          value={permissions}
          onChange={(v) => {
            setPermissions(v);
            changed();
          }}
        >
          <Label>{t("residentPermissions")}</Label>
          <Description>{t("residentPermissionsHint")}</Description>
          {MEMBER_PERMISSIONS.map((p) => (
            <Checkbox key={p} value={p}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <Label>{permissionName(permissionKey(p))}</Label>
              </Checkbox.Content>
            </Checkbox>
          ))}
        </CheckboxGroup>
      </section>

      <section aria-labelledby="faults" className="flex flex-col gap-4">
        <h2 id="faults" className="text-lg font-semibold">
          {t("faults")}
        </h2>
        <CheckboxGroup
          value={codes}
          onChange={(v) => {
            setCodes(v);
            changed();
          }}
          isInvalid={!!categoriesError}
        >
          <Label>{t("faultCategories")}</Label>
          {FAULT_CATEGORY_CODES.map((c) => (
            <Checkbox key={c} value={c}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <Label>{t(`categories.${c}`)}</Label>
              </Checkbox.Content>
            </Checkbox>
          ))}
        </CheckboxGroup>

        {custom.length > 0 && (
          <ul className="flex flex-col gap-2" aria-label={t("ownCategories")}>
            {custom.map((name, i) => (
              <li
                key={`${name}-${i}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
              >
                <span className="min-w-0 truncate">{name}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t("removeCategoryLabel", { name })}
                  onPress={() => {
                    setCustom(custom.filter((_, j) => j !== i));
                    changed();
                  }}
                >
                  {t("removeCategory")}
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-end gap-2">
          <TextField
            className="flex-1"
            value={newCategory}
            onChange={setNewCategory}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCategory();
              }
            }}
          >
            <Label>{t("newCategory")}</Label>
            <Input maxLength={40} />
          </TextField>
          <Button variant="secondary" onPress={addCategory}>
            {t("addCategory")}
          </Button>
        </div>
        {categoriesError && (
          <p role="alert" className="text-sm text-danger">
            {categoriesError === "empty"
              ? t("categoriesEmpty")
              : categoriesError === "duplicate"
                ? t("categoriesDuplicate")
                : t("invalid")}
          </p>
        )}
      </section>

      {saved && (
        <p
          role="status"
          className="rounded-lg bg-success-soft px-3 py-2 text-foreground"
        >
          {t("saved")}
        </p>
      )}
      <div>
        <Button type="submit" isPending={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
