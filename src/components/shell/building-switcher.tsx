"use client";

import { Label, ListBox, Select } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { selectBuilding } from "@/server/actions/building";

type Option = { id: string; kuName: string; address: string };

/** Shown only to people who belong to more than one building. */
export function BuildingSwitcher({
  buildings,
  currentId,
}: {
  buildings: Option[];
  currentId: string;
}) {
  const t = useTranslations("Header");
  const [pending, startTransition] = useTransition();

  return (
    <Select
      className="w-full max-w-xs"
      value={currentId}
      isDisabled={pending}
      onChange={(key) => {
        if (typeof key === "string" && key !== currentId) {
          startTransition(() => selectBuilding(key));
        }
      }}
    >
      <Label className="sr-only">{t("switchBuilding")}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {buildings.map((b) => (
            <ListBox.Item key={b.id} id={b.id} textValue={b.address}>
              {b.address}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
