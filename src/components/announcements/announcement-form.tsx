"use client";

import {
  Button,
  Checkbox,
  Description,
  FieldError,
  Input,
  Label,
  ListBox,
  Select,
  Tabs,
  TextArea,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Markdown } from "@/components/markdown";
import { Link, useRouter } from "@/i18n/navigation";
import {
  BODY_MAX,
  TITLE_MAX,
  type AnnouncementInput,
} from "@/lib/announcements";
import { saveAnnouncementAction } from "@/server/actions/announcements";

const WHOLE_BUILDING = "building";

type Field = keyof AnnouncementInput;

/** Creates (no `id`) or edits an announcement; the board only. */
export function AnnouncementForm({
  buildingId,
  id,
  staircases,
  initial,
  cancelHref,
}: {
  buildingId: string;
  id?: string;
  staircases: { id: string; number: number }[];
  initial?: AnnouncementInput;
  cancelHref: string;
}) {
  const t = useTranslations("Announcements");
  const router = useRouter();
  const [values, setValues] = useState<AnnouncementInput>(
    initial ?? {
      title: "",
      body: "",
      staircaseId: "",
      isPinned: false,
      visibleUntil: "",
    },
  );
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [pending, startTransition] = useTransition();

  const set = <F extends Field>(field: F, value: AnnouncementInput[F]) =>
    setValues((v) => ({ ...v, [field]: value }));

  const errorText = (field: Field) => {
    const code = errors[field];
    if (code === "required") return t("required");
    if (code === "past") return t("past");
    if (code === "tooLong")
      return t("tooLong", { max: field === "title" ? TITLE_MAX : BODY_MAX });
    return t("invalid");
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveAnnouncementAction(
        buildingId,
        id ?? null,
        values,
      );
      if (result.status === "saved") {
        router.push(`/announcements/${result.id}`);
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
        onChange={(v) => set("title", v)}
        isRequired
        isInvalid={!!errors.title}
      >
        <Label>{t("fieldTitle")}</Label>
        <Input maxLength={TITLE_MAX} />
        <FieldError>{errorText("title")}</FieldError>
      </TextField>

      <Tabs>
        <Tabs.ListContainer>
          <Tabs.List aria-label={t("editorTabs")}>
            <Tabs.Tab id="write">
              {t("write")}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="preview">
              {t("preview")}
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <Tabs.Panel id="write" className="pt-3">
          <TextField
            value={values.body}
            onChange={(v) => set("body", v)}
            isRequired
            isInvalid={!!errors.body}
          >
            <Label>{t("fieldBody")}</Label>
            <TextArea rows={10} maxLength={BODY_MAX} />
            <Description>{t("bodyHint")}</Description>
            <FieldError>{errorText("body")}</FieldError>
          </TextField>
        </Tabs.Panel>
        <Tabs.Panel id="preview" className="pt-3">
          <div className="min-h-40 rounded-xl border border-border p-4">
            {values.body.trim() === "" ? (
              <p className="text-muted">{t("previewEmpty")}</p>
            ) : (
              <Markdown>{values.body}</Markdown>
            )}
          </div>
        </Tabs.Panel>
      </Tabs>

      {staircases.length > 1 && (
        <Select
          value={
            values.staircaseId === "" ? WHOLE_BUILDING : values.staircaseId
          }
          onChange={(key) =>
            set(
              "staircaseId",
              key === null || key === WHOLE_BUILDING ? "" : String(key),
            )
          }
          isInvalid={!!errors.staircaseId}
        >
          <Label>{t("audience")}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              <ListBox.Item id={WHOLE_BUILDING} textValue={t("wholeBuilding")}>
                {t("wholeBuilding")}
                <ListBox.ItemIndicator />
              </ListBox.Item>
              {staircases.map((s) => {
                const name = t("staircase", { number: s.number });
                return (
                  <ListBox.Item key={s.id} id={s.id} textValue={name}>
                    {name}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                );
              })}
            </ListBox>
          </Select.Popover>
          <FieldError>{errorText("staircaseId")}</FieldError>
        </Select>
      )}

      <TextField
        type="date"
        value={values.visibleUntil}
        onChange={(v) => set("visibleUntil", v)}
        isInvalid={!!errors.visibleUntil}
      >
        <Label>{t("fieldVisibleUntil")}</Label>
        <Input />
        <Description>{t("visibleUntilHint")}</Description>
        <FieldError>{errorText("visibleUntil")}</FieldError>
      </TextField>

      <Checkbox
        isSelected={values.isPinned}
        onChange={(v) => set("isPinned", v)}
      >
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label>{t("pin")}</Label>
          <Description>{t("pinHint")}</Description>
        </Checkbox.Content>
      </Checkbox>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" isPending={pending}>
          {id ? t("save") : t("publish")}
        </Button>
        <Link
          href={cancelHref}
          className="inline-flex items-center px-3 font-medium underline"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
