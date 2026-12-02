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
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useDocumentCategoryName } from "@/components/documents/category-name";
import { MEMBER_PERMISSIONS, type MemberPermission } from "@/db/schema/enums";
import { Link } from "@/i18n/navigation";
import {
  FAULT_CATEGORY_CODES,
  VOTING_RULES,
  type BuildingRules,
  type RulesEditInput,
} from "@/lib/building/rules";
import { DOCUMENT_CATEGORIES } from "@/lib/documents";
import { permissionKey } from "@/lib/permissions";
import { updateRulesAction } from "@/server/actions/building-rules";
import { CategoryEditor } from "./category-editor";

type TextFieldName =
  "maxRepresentedOwners" | "readingsDeadlineDay" | "readingsReminderDaysBefore";

/** Select key for "no statutes document". */
const NO_DOCUMENT = "none";

export function RulesForm({
  buildingId,
  rules,
  documents,
}: {
  buildingId: string;
  rules: BuildingRules;
  /** Documents of the building, to choose the statutes from. */
  documents: { id: string; title: string }[];
}) {
  const t = useTranslations("Rules");
  const permissionName = useTranslations("Permissions");
  const documentCategoryName = useDocumentCategoryName();
  const [text, setText] = useState<Record<TextFieldName, string>>({
    maxRepresentedOwners: rules.maxRepresentedOwners?.toString() ?? "",
    readingsDeadlineDay: String(rules.readingsDeadlineDay),
    readingsReminderDaysBefore: String(rules.readingsReminderDaysBefore),
  });
  const [votingRule, setVotingRule] = useState(rules.votingRule);
  const [permissions, setPermissions] = useState<string[]>(
    rules.residentDefaultPermissions,
  );
  const [faultCategories, setFaultCategories] = useState(rules.faultCategories);
  const [documentCategories, setDocumentCategories] = useState(
    rules.documentCategories,
  );
  // A deleted document is no longer offered
  const [sourceDocument, setSourceDocument] = useState(
    documents.some((d) => d.id === rules.rulesSourceDocumentId)
      ? rules.rulesSourceDocumentId
      : null,
  );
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

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const input: RulesEditInput = {
      ...text,
      votingRule,
      residentDefaultPermissions: permissions as MemberPermission[],
      faultCategories,
      documentCategories,
      rulesSourceDocumentId: sourceDocument,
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
        <CategoryEditor
          label={t("faultCategories")}
          ownLabel={t("ownCategories")}
          newLabel={t("newCategory")}
          codes={FAULT_CATEGORY_CODES}
          codeName={(c) =>
            t(`categories.${c as (typeof FAULT_CATEGORY_CODES)[number]}`)
          }
          value={faultCategories}
          onChange={(v) => {
            setFaultCategories(v);
            changed();
          }}
          error={errors.faultCategories}
        />
      </section>

      <section aria-labelledby="documents" className="flex flex-col gap-4">
        <h2 id="documents" className="text-lg font-semibold">
          {t("documents")}
        </h2>
        <CategoryEditor
          label={t("documentCategories")}
          ownLabel={t("ownDocumentCategories")}
          newLabel={t("newDocumentCategory")}
          codes={DOCUMENT_CATEGORIES}
          codeName={documentCategoryName}
          value={documentCategories}
          onChange={(v) => {
            setDocumentCategories(v);
            changed();
          }}
          error={errors.documentCategories}
        />
        <Select
          value={sourceDocument ?? NO_DOCUMENT}
          onChange={(key) => {
            if (key === null) return;
            setSourceDocument(key === NO_DOCUMENT ? null : String(key));
            changed();
          }}
          isInvalid={!!errors.rulesSourceDocumentId}
        >
          <Label>{t("sourceDocument")}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Description>{t("sourceDocumentHint")}</Description>
          <Select.Popover>
            <ListBox>
              <ListBox.Item
                key={NO_DOCUMENT}
                id={NO_DOCUMENT}
                textValue={t("noSourceDocument")}
              >
                {t("noSourceDocument")}
                <ListBox.ItemIndicator />
              </ListBox.Item>
              {documents.map((d) => (
                <ListBox.Item key={d.id} id={d.id} textValue={d.title}>
                  {d.title}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
          <FieldError>{t("invalid")}</FieldError>
        </Select>
        {rules.rulesSourceDocumentId &&
          rules.rulesSourceDocumentId === sourceDocument && (
            <p>
              <Link
                href={`/documents/${sourceDocument}`}
                className="font-medium underline"
              >
                {t("openSourceDocument")}
              </Link>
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
