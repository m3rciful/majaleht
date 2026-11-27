"use client";

import { Label, Radio, RadioGroup } from "@heroui/react";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";

// Each language is named in itself, so people find their own
const LANGUAGE_NAMES: Record<AppLocale, string> = {
  en: "English",
  et: "Eesti",
  ru: "Русский",
};

/**
 * Switches the UI language: opens the same page under the new locale; the
 * proxy remembers the choice in the NEXT_LOCALE cookie.
 */
export function LanguageSwitcher() {
  const t = useTranslations("Profile");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <RadioGroup
      value={locale}
      isDisabled={pending}
      onChange={(next) =>
        startTransition(() =>
          router.replace(pathname, { locale: next as AppLocale }),
        )
      }
    >
      <Label>{t("language")}</Label>
      {routing.locales.map((code) => (
        <Radio key={code} value={code}>
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <Label lang={code}>{LANGUAGE_NAMES[code]}</Label>
          </Radio.Content>
        </Radio>
      ))}
    </RadioGroup>
  );
}
