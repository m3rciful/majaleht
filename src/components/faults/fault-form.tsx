"use client";

import {
  Button,
  Description,
  FieldError,
  Input,
  Label,
  ListBox,
  Select,
  TextArea,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  DESCRIPTION_MAX,
  LOCATION_MAX,
  MAX_PHOTOS,
  PHOTO_ACCEPT,
  TITLE_MAX,
  type FaultInput,
} from "@/lib/faults";
import { createFaultAction } from "@/server/actions/faults";
import { useFaultCategoryName } from "./category-name";
import { shrinkPhoto } from "./shrink-photo";

/** Select key for common areas (an apartment is chosen by its id). */
const COMMON = "common";

/**
 * A new fault report with photos. `apartments` are those the user may
 * report for; `canReportCommon` adds common areas.
 */
export function FaultForm({
  buildingId,
  canReportCommon,
  apartments,
  categories,
}: {
  buildingId: string;
  canReportCommon: boolean;
  apartments: { id: string; number: string }[];
  categories: string[];
}) {
  const t = useTranslations("Faults");
  const categoryName = useFaultCategoryName();
  const router = useRouter();
  const [values, setValues] = useState<FaultInput>({
    title: "",
    description: "",
    category: "",
    // Common areas first; otherwise the (often only) own apartment
    apartmentId: canReportCommon ? "" : (apartments[0]?.id ?? ""),
    locationNote: "",
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [pending, startTransition] = useTransition();

  const previews = useMemo(
    () => photos.map((p) => URL.createObjectURL(p)),
    [photos],
  );
  useEffect(
    () => () => previews.forEach((url) => URL.revokeObjectURL(url)),
    [previews],
  );

  const errorText = (field: string, max?: number) => {
    const code = errors[field];
    if (field === "photos") {
      if (code === "tooMany") return t("photosTooMany", { max: MAX_PHOTOS });
      if (code === "tooLarge") return t("photosTooLarge");
      return t("photosBadType");
    }
    if (code === "required") return t("required");
    if (code === "tooLong") return t("tooLong", { max: max ?? 0 });
    return t("invalid");
  };

  function addPhotos(list: FileList | null) {
    if (!list) return;
    setPhotos([...photos, ...Array.from(list)].slice(0, MAX_PHOTOS));
    setErrors({ ...errors, photos: undefined });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const form = new FormData();
      for (const [name, value] of Object.entries(values)) form.set(name, value);
      for (const photo of await Promise.all(photos.map(shrinkPhoto)))
        form.append("photos", photo);
      const result = await createFaultAction(buildingId, form);
      if (result.status === "saved") {
        router.push(`/faults/${result.id}`);
      } else {
        setErrors(
          Object.fromEntries(result.fields.map((f) => [f.field, f.message])),
        );
      }
    });
  }

  const place = values.apartmentId === "" ? COMMON : values.apartmentId;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <Select
        value={place}
        onChange={(key) =>
          key !== null &&
          setValues({
            ...values,
            apartmentId: key === COMMON ? "" : String(key),
          })
        }
        isInvalid={!!errors.apartmentId}
      >
        <Label>{t("fieldPlace")}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        {place === COMMON && <Description>{t("placeCommonHint")}</Description>}
        <Select.Popover>
          <ListBox>
            {canReportCommon && (
              <ListBox.Item
                key={COMMON}
                id={COMMON}
                textValue={t("commonAreas")}
              >
                {t("commonAreas")}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            )}
            {apartments.map((a) => {
              const name = t("apartment", { number: a.number });
              return (
                <ListBox.Item key={a.id} id={a.id} textValue={name}>
                  {name}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              );
            })}
          </ListBox>
        </Select.Popover>
        <FieldError>{errorText("apartmentId")}</FieldError>
      </Select>

      <Select
        value={values.category === "" ? null : values.category}
        onChange={(key) =>
          key !== null && setValues({ ...values, category: String(key) })
        }
        isRequired
        isInvalid={!!errors.category}
      >
        <Label>{t("fieldCategory")}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {categories.map((c) => (
              <ListBox.Item key={c} id={c} textValue={categoryName(c)}>
                {categoryName(c)}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
        <FieldError>{errorText("category")}</FieldError>
      </Select>

      <TextField
        value={values.title}
        onChange={(v) => setValues({ ...values, title: v })}
        isRequired
        isInvalid={!!errors.title}
      >
        <Label>{t("fieldTitle")}</Label>
        <Input maxLength={TITLE_MAX} />
        <Description>{t("titleHint")}</Description>
        <FieldError>{errorText("title", TITLE_MAX)}</FieldError>
      </TextField>

      <TextField
        value={values.description}
        onChange={(v) => setValues({ ...values, description: v })}
        isRequired
        isInvalid={!!errors.description}
      >
        <Label>{t("fieldDescription")}</Label>
        <TextArea rows={4} maxLength={DESCRIPTION_MAX} />
        <FieldError>{errorText("description", DESCRIPTION_MAX)}</FieldError>
      </TextField>

      <TextField
        value={values.locationNote}
        onChange={(v) => setValues({ ...values, locationNote: v })}
        isInvalid={!!errors.locationNote}
      >
        <Label>{t("fieldLocation")}</Label>
        <Input maxLength={LOCATION_MAX} />
        <Description>{t("locationHint")}</Description>
        <FieldError>{errorText("locationNote", LOCATION_MAX)}</FieldError>
      </TextField>

      <div className="flex flex-col gap-2">
        <label htmlFor="fault-photos" className="text-sm font-medium">
          {t("fieldPhotos")}
        </label>
        <input
          id="fault-photos"
          type="file"
          accept={PHOTO_ACCEPT}
          multiple
          disabled={photos.length >= MAX_PHOTOS}
          // Same file chosen again after removing it: still a change
          value=""
          onChange={(e) => addPhotos(e.target.files)}
          aria-invalid={!!errors.photos || undefined}
          aria-describedby={
            errors.photos
              ? "fault-photos-hint fault-photos-error"
              : "fault-photos-hint"
          }
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-secondary file:px-4 file:py-2 file:font-medium"
        />
        <p id="fault-photos-hint" className="text-sm text-muted">
          {t("photosHint", { max: MAX_PHOTOS })}
        </p>
        {photos.length > 0 && (
          <ul
            className="grid grid-cols-3 gap-2 sm:grid-cols-5"
            aria-label={t("photosChosen", { count: photos.length })}
          >
            {photos.map((photo, i) => (
              <li key={previews[i]} className="flex flex-col gap-1">
                {/* Local preview of a chosen file: next/image cannot load blob: URLs */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previews[i]}
                  alt={t("photo", { number: i + 1 })}
                  className="aspect-square w-full rounded-lg object-cover"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`${t("delete")}: ${t("photo", { number: i + 1 })}`}
                  onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                >
                  {t("delete")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {errors.photos && (
          <p id="fault-photos-error" className="text-sm text-danger">
            {errorText("photos")}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" isPending={pending}>
          {t("submit")}
        </Button>
        <Link
          href="/faults"
          className="inline-flex items-center px-3 font-medium underline"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
