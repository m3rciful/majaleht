"use client";

import {
  Button,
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
import type { ApartmentStatus } from "@/db/schema/enums";
import type { AppLocale } from "@/i18n/routing";
import type { ApartmentEditInput } from "@/lib/building/apartment";
import { updateApartmentAction } from "@/server/actions/apartments";
import type { ApartmentDetails } from "@/server/apartments";

type Field = Exclude<keyof ApartmentEditInput, "status">;

/** Numbers as the user's language writes them: 54,3 in et/ru, 54.3 in en. */
function toText(locale: AppLocale, value: number | null): string {
  if (value === null) return "";
  return new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumFractionDigits: 2,
  }).format(value);
}

export function ApartmentForm({
  locale,
  apartment,
}: {
  locale: AppLocale;
  apartment: ApartmentDetails;
}) {
  const t = useTranslations("Building");
  const [values, setValues] = useState<Record<Field, string>>({
    rooms: toText(locale, apartment.rooms),
    areaM2: toText(locale, apartment.areaM2),
    shareNumerator: toText(locale, apartment.shareNumerator),
    shareDenominator: toText(locale, apartment.shareDenominator),
  });
  const [status, setStatus] = useState<ApartmentStatus>(apartment.status);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const field = (name: Field, label: string, description?: string) => (
    <TextField
      value={values[name]}
      onChange={(v) => {
        setValues({ ...values, [name]: v });
        setSaved(false);
      }}
      isInvalid={!!errors[name]}
    >
      <Label>{label}</Label>
      <Input inputMode="decimal" />
      {description && <Description>{description}</Description>}
      <FieldError>
        {errors[name] === "incomplete" ? t("shareIncomplete") : t("invalid")}
      </FieldError>
    </TextField>
  );

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    startTransition(async () => {
      const result = await updateApartmentAction(apartment.id, {
        ...values,
        status,
      });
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
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="grid grid-cols-2 gap-4">
        {field("rooms", t("roomsLabel"))}
        {field("areaM2", t("areaLabel"))}
      </div>
      <div className="flex flex-col gap-1">
        <div className="grid grid-cols-2 gap-4">
          {field("shareNumerator", t("shareNumerator"))}
          {field("shareDenominator", t("shareDenominator"))}
        </div>
        <p className="text-sm text-muted">{t("shareHint")}</p>
      </div>

      <RadioGroup
        value={status}
        onChange={(v) => {
          setStatus(v as ApartmentStatus);
          setSaved(false);
        }}
      >
        <Label>{t("status")}</Label>
        {(["active", "vacant"] as const).map((s) => (
          <Radio key={s} value={s}>
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>
                {s === "active" ? t("statusActive") : t("statusVacant")}
              </Label>
            </Radio.Content>
          </Radio>
        ))}
        <Description>{t("vacantHint")}</Description>
      </RadioGroup>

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
