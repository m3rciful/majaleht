"use client";

import {
  Description,
  FieldError,
  Input,
  Label,
  TextArea,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import {
  DOCUMENT_ACCEPT,
  MAX_DOCUMENT_BYTES,
  NOTE_MAX,
  type VersionInput,
} from "@/lib/documents";

const MAX_MB = MAX_DOCUMENT_BYTES / (1024 * 1024);

/** Error codes from the actions → messages (`max` for length and size). */
export function useDocumentErrors() {
  const t = useTranslations("Documents");
  return (field: string, code: string | undefined, max?: number) => {
    if (field === "file") {
      if (code === "tooLarge") return t("fileTooLarge", { max: MAX_MB });
      if (code === "badType") return t("fileBadType");
      return t("fileRequired");
    }
    if (code === "required") return t("required");
    if (code === "tooLong") return t("tooLong", { max: max ?? 0 });
    return t("invalid");
  };
}

/** The file, its date and a note: part of both upload forms. */
export function VersionFields({
  idPrefix,
  values,
  onChange,
  fileRef,
  errors,
}: {
  idPrefix: string;
  values: VersionInput;
  onChange: (values: VersionInput) => void;
  fileRef: RefObject<HTMLInputElement | null>;
  errors: Partial<Record<string, string>>;
}) {
  const t = useTranslations("Documents");
  const errorText = useDocumentErrors();
  const fileId = `${idPrefix}-file`;
  const fileHintId = `${fileId}-hint`;
  const fileErrorId = `${fileId}-error`;

  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor={fileId} className="text-sm font-medium">
          {t("fieldFile")}
        </label>
        <input
          ref={fileRef}
          id={fileId}
          type="file"
          accept={DOCUMENT_ACCEPT}
          aria-invalid={!!errors.file || undefined}
          aria-describedby={
            errors.file ? `${fileHintId} ${fileErrorId}` : fileHintId
          }
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-secondary file:px-4 file:py-2 file:font-medium"
        />
        <p id={fileHintId} className="text-sm text-muted">
          {t("fileHint", { max: MAX_MB })}
        </p>
        {errors.file && (
          <p id={fileErrorId} className="text-sm text-danger">
            {errorText("file", errors.file)}
          </p>
        )}
      </div>

      <TextField
        type="date"
        value={values.documentDate}
        onChange={(v) => onChange({ ...values, documentDate: v })}
        isInvalid={!!errors.documentDate}
      >
        <Label>{t("fieldDate")}</Label>
        <Input />
        <Description>{t("dateHint")}</Description>
        <FieldError>
          {errorText("documentDate", errors.documentDate)}
        </FieldError>
      </TextField>

      <TextField
        value={values.note}
        onChange={(v) => onChange({ ...values, note: v })}
        isInvalid={!!errors.note}
      >
        <Label>{t("fieldNote")}</Label>
        <TextArea rows={2} maxLength={NOTE_MAX} />
        <Description>{t("noteHint")}</Description>
        <FieldError>{errorText("note", errors.note, NOTE_MAX)}</FieldError>
      </TextField>
    </>
  );
}

/** Form data for the upload actions: the text fields and the chosen file. */
export function uploadFormData(
  fields: Record<string, string>,
  fileRef: RefObject<HTMLInputElement | null>,
): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const file = fileRef.current?.files?.[0];
  if (file) form.set("file", file);
  return form;
}
