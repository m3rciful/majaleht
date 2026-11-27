import type messages from "../messages/en.json";
import type { routing } from "./i18n/routing";

// Type-safe translations: t("Home.title") is checked against messages/en.json,
// and useLocale()/getLocale() return "en" | "et" | "ru".
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
