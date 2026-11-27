import { defineRouting } from "next-intl/routing";

// UI languages. English is the default; Estonian second, Russian third.
// URLs always carry the locale (/en/…, /et/…, /ru/…); `/` is redirected by
// src/proxy.ts using the NEXT_LOCALE cookie or the browser's Accept-Language.
export const routing = defineRouting({
  locales: ["en", "et", "ru"],
  defaultLocale: "en",
  // The language chosen in the profile is remembered for a year
  localeCookie: { maxAge: 60 * 60 * 24 * 365 },
});

export type AppLocale = (typeof routing.locales)[number];
