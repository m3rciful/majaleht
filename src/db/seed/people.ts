// Fictional people for seed data. No real persons: names are combined from
// common first names and surnames, e-mails use the reserved .test domain.
import type { Locale } from "@/db/schema";

type Person = { first: string; last: string };
type Family = { male: string; female: string };

const ESTONIAN = {
  male: ["Jaan", "Peeter", "Toomas", "Margus", "Andres", "Tarmo", "Rein"],
  female: ["Mari", "Kati", "Liis", "Anu", "Tiina", "Kadri", "Maie"],
  surnames: [
    "Tamm",
    "Saar",
    "Sepp",
    "Mägi",
    "Kask",
    "Kukk",
    "Rebane",
    "Ilves",
    "Pärn",
    "Koppel",
  ].map((s): Family => ({ male: s, female: s })),
};

// Russian surnames change with gender (Ivanov / Ivanova)
const RUSSIAN = {
  male: ["Ivan", "Sergei", "Aleksei", "Dmitri", "Nikolai", "Andrei", "Pavel"],
  female: ["Olga", "Tatjana", "Svetlana", "Jelena", "Natalja", "Irina", "Anna"],
  surnames: [
    "Ivanov",
    "Petrov",
    "Smirnov",
    "Kuznetsov",
    "Popov",
    "Vassiljev",
    "Sokolov",
    "Mihhailov",
    "Fjodorov",
    "Morozov",
  ].map((s): Family => ({ male: s, female: `${s}a` })),
};

/** Deterministic pseudo-random numbers (mulberry32): same seed, same data. */
export function createRandom(seed: number) {
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(random() * items.length)]!;
  return { random, pick };
}

export type Household = {
  locale: Locale;
  /** Members share the surname, in its gendered form. */
  person: (gender: "male" | "female") => Person;
};

/** A family: Kohtla-Järve is mostly Russian-speaking, so ~70% `ru`. */
export function createHousehold(
  rnd: ReturnType<typeof createRandom>,
): Household {
  const roll = rnd.random();
  const locale: Locale = roll < 0.7 ? "ru" : roll < 0.97 ? "et" : "en";
  const names = locale === "ru" ? RUSSIAN : ESTONIAN;
  const family = rnd.pick(names.surnames);
  return {
    locale,
    person: (gender) => ({
      first: rnd.pick(names[gender]),
      last: family[gender],
    }),
  };
}

/**
 * Returns a function that makes unique addresses within one seed run:
 * `jaan.tamm@example.test`, then `jaan.tamm2@example.test`; ASCII only.
 */
export function createEmailRegistry() {
  const used = new Map<string, number>();
  return ({ first, last }: Person): string => {
    const base = `${first}.${last}`
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return `${base}${n > 1 ? n : ""}@example.test`;
  };
}
