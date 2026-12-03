"use client";

import { Label, Radio, RadioGroup } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { parseTheme, THEMES, type Theme } from "@/lib/theme";
import { getStoredTheme, setTheme, subscribeTheme } from "./theme-store";

// The server cannot know the stored choice: it renders "system", and React
// switches to the stored one right after hydration
const serverTheme = (): Theme => "system";

/** Light, dark or as on the device; remembered in this browser. */
export function ThemeSwitcher() {
  const t = useTranslations("Theme");
  const theme = useSyncExternalStore(
    subscribeTheme,
    getStoredTheme,
    serverTheme,
  );

  return (
    <RadioGroup value={theme} onChange={(next) => setTheme(parseTheme(next))}>
      <Label>{t("label")}</Label>
      {THEMES.map((option) => (
        <Radio key={option} value={option}>
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <Label>{t(option)}</Label>
          </Radio.Content>
        </Radio>
      ))}
    </RadioGroup>
  );
}
