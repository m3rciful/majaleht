// Renders a component with translations, like the [locale] layout does.
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import en from "../../messages/en.json";
import et from "../../messages/et.json";
import ru from "../../messages/ru.json";
import type { AppLocale } from "@/i18n/routing";

const messages = { en, et, ru };

export function renderWithIntl(ui: ReactElement, locale: AppLocale = "en") {
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="Europe/Tallinn"
    >
      {ui}
    </NextIntlClientProvider>,
  );
}
