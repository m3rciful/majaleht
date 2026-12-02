"use client";

import {
  Button,
  Checkbox,
  CheckboxGroup,
  Input,
  Label,
  TextField,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState } from "react";

/**
 * A building's list of categories: known codes as checkboxes (translated by
 * `codeName`), the building's own names below them. The value keeps the
 * codes in their usual order, then the own names.
 */
export function CategoryEditor({
  label,
  ownLabel,
  newLabel,
  codes,
  codeName,
  value,
  onChange,
  error,
}: {
  label: string;
  /** Accessible name of the list of own categories. */
  ownLabel: string;
  /** Label of the field for a new category. */
  newLabel: string;
  codes: readonly string[];
  codeName: (code: string) => string;
  value: string[];
  onChange: (value: string[]) => void;
  /** Error code from the action: "empty", "duplicate" or another. */
  error?: string;
}) {
  const t = useTranslations("Rules");
  const [newCategory, setNewCategory] = useState("");
  const checked = value.filter((c) => codes.includes(c));
  const custom = value.filter((c) => !codes.includes(c));

  const update = (nextChecked: string[], nextCustom: string[]) =>
    onChange([...codes.filter((c) => nextChecked.includes(c)), ...nextCustom]);

  function add() {
    const name = newCategory.trim();
    if (name === "") return;
    update(checked, [...custom, name]);
    setNewCategory("");
  }

  return (
    <>
      <CheckboxGroup
        value={checked}
        onChange={(v) => update(v, custom)}
        isInvalid={!!error}
      >
        <Label>{label}</Label>
        {codes.map((c) => (
          <Checkbox key={c} value={c}>
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              <Label>{codeName(c)}</Label>
            </Checkbox.Content>
          </Checkbox>
        ))}
      </CheckboxGroup>

      {custom.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label={ownLabel}>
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
                onPress={() =>
                  update(
                    checked,
                    custom.filter((_, j) => j !== i),
                  )
                }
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
              add();
            }
          }}
        >
          <Label>{newLabel}</Label>
          <Input maxLength={40} />
        </TextField>
        <Button variant="secondary" onPress={add}>
          {t("addCategory")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error === "empty"
            ? t("categoriesEmpty")
            : error === "duplicate"
              ? t("categoriesDuplicate")
              : t("invalid")}
        </p>
      )}
    </>
  );
}
