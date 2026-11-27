import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import et from "../../messages/et.json";
import ru from "../../messages/ru.json";

// English is the reference (and the source of the message types in
// src/global.ts). Every language must have exactly the same keys and use the
// same ICU arguments, e.g. {count} or {name}.

type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(messages).flatMap(([key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof value === "string"
        ? [[path, value]]
        : Object.entries(flatten(value, path));
    }),
  );
}

/** Top-level ICU argument names: "{count, plural, …}" → "count". */
function argumentsOf(message: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  for (let i = 0; i < message.length; i++) {
    if (message[i] === "{") {
      if (depth === 0) {
        const name = /^\{\s*([\w]+)/.exec(message.slice(i))?.[1];
        if (name) names.add(name);
      }
      depth++;
    } else if (message[i] === "}") depth--;
  }
  return [...names].sort();
}

const reference = flatten(en);
const others = { et: flatten(et), ru: flatten(ru) };

/** Keys at every level; next-intl reads "." in a key as nesting. */
function keysOf(messages: Messages): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [key] : [key, ...keysOf(value)],
  );
}

describe("message keys", () => {
  it("contain no dots", () => {
    for (const messages of [en, et, ru]) {
      expect(keysOf(messages).filter((k) => k.includes("."))).toEqual([]);
    }
  });
});

describe.each(Object.entries(others))("messages/%s.json", (_, messages) => {
  it("has the same keys as en.json", () => {
    expect(Object.keys(messages).sort()).toEqual(Object.keys(reference).sort());
  });

  it("has no empty messages", () => {
    const empty = Object.entries(messages).filter(([, v]) => !v.trim());
    expect(empty).toEqual([]);
  });

  it("uses the same ICU arguments as en.json", () => {
    const mismatches = Object.entries(reference)
      .filter(([key]) => key in messages)
      .filter(
        ([key, value]) =>
          argumentsOf(value).join() !== argumentsOf(messages[key]!).join(),
      )
      .map(([key]) => key);
    expect(mismatches).toEqual([]);
  });
});
