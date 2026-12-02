"use client";

import {
  Button,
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
import { useRef, useState, useTransition } from "react";
import { DOCUMENT_VISIBILITIES } from "@/db/schema/enums";
import { Link, useRouter } from "@/i18n/navigation";
import {
  TITLE_MAX,
  type DocumentInput,
  type VersionInput,
} from "@/lib/documents";
import {
  createDocumentAction,
  updateDocumentAction,
  type SaveDocumentResult,
} from "@/server/actions/documents";
import { useDocumentCategoryName } from "./category-name";
import {
  uploadFormData,
  useDocumentErrors,
  VersionFields,
} from "./version-fields";

type Props = {
  /** The building's categories (for an edit also the document's own). */
  categories: string[];
  cancelHref: string;
} & (
  | { mode: "create"; buildingId: string }
  | { mode: "edit"; documentId: string; initial: DocumentInput }
);

/**
 * A new document with its file, or the title, category and visibility of an
 * existing one (new files go through the version form). The board only.
 */
export function DocumentForm(props: Props) {
  const t = useTranslations("Documents");
  const errorText = useDocumentErrors();
  const categoryName = useDocumentCategoryName();
  const router = useRouter();
  const [values, setValues] = useState<DocumentInput>(
    props.mode === "edit"
      ? props.initial
      : {
          title: "",
          category: props.categories.includes("other")
            ? "other"
            : (props.categories[0] ?? ""),
          visibility: "residents",
        },
  );
  const [version, setVersion] = useState<VersionInput>({
    documentDate: "",
    note: "",
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      let result: SaveDocumentResult;
      if (props.mode === "create") {
        result = await createDocumentAction(
          props.buildingId,
          uploadFormData({ ...values, ...version }, fileRef),
        );
      } else {
        result = await updateDocumentAction(props.documentId, values);
      }
      if (result.status === "saved") {
        router.push(`/documents/${result.id}`);
      } else {
        setErrors(
          Object.fromEntries(result.fields.map((f) => [f.field, f.message])),
        );
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <TextField
        value={values.title}
        onChange={(v) => setValues({ ...values, title: v })}
        isRequired
        isInvalid={!!errors.title}
      >
        <Label>{t("fieldTitle")}</Label>
        <Input maxLength={TITLE_MAX} />
        <FieldError>{errorText("title", errors.title, TITLE_MAX)}</FieldError>
      </TextField>

      <Select
        value={values.category}
        onChange={(key) =>
          key !== null &&
          setValues({
            ...values,
            category: String(key),
          })
        }
        isInvalid={!!errors.category}
      >
        <Label>{t("fieldCategory")}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {props.categories.map((c) => (
              <ListBox.Item key={c} id={c} textValue={categoryName(c)}>
                {categoryName(c)}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
        <FieldError>{errorText("category", errors.category)}</FieldError>
      </Select>

      <RadioGroup
        value={values.visibility}
        onChange={(v) =>
          setValues({
            ...values,
            visibility: v as DocumentInput["visibility"],
          })
        }
        isInvalid={!!errors.visibility}
      >
        <Label>{t("fieldVisibility")}</Label>
        {DOCUMENT_VISIBILITIES.map((v) => (
          <Radio key={v} value={v}>
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>{t(`visibility.${v}`)}</Label>
            </Radio.Content>
            <Description>{t(`visibilityHints.${v}`)}</Description>
          </Radio>
        ))}
        <FieldError>{errorText("visibility", errors.visibility)}</FieldError>
      </RadioGroup>

      {props.mode === "create" && (
        <VersionFields
          idPrefix="document"
          values={version}
          onChange={setVersion}
          fileRef={fileRef}
          errors={errors}
        />
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" isPending={pending}>
          {props.mode === "create" ? t("upload") : t("save")}
        </Button>
        <Link
          href={props.cancelHref}
          className="inline-flex items-center px-3 font-medium underline"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
