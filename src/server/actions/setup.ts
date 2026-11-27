"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { AppLocale } from "@/i18n/routing";
import { getAuth } from "../auth";
import {
  createFirstAdmin,
  isSetupOpen,
  isValidSetupToken,
  SetupClosedError,
} from "../setup";

export type SetupState =
  | { status: "idle" }
  | {
      status: "invalid";
      fields: { name?: boolean; email?: boolean };
      values: { name: string; email: string };
    }
  | { status: "closed" }
  | { status: "done"; email: string };

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
});

/** Creates the first system admin and e-mails them a sign-in link. */
export async function completeSetup(
  locale: AppLocale,
  token: string,
  _previous: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const db = getDb();
  // Checked again here: the page could be open in an old tab
  if (!isValidSetupToken(token) || !(await isSetupOpen(db))) {
    return { status: "closed" };
  }

  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
  };
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const fields = Object.fromEntries(
      parsed.error.issues.map((i) => [String(i.path[0]), true]),
    );
    return { status: "invalid", fields, values };
  }

  try {
    await createFirstAdmin(db, { ...parsed.data, locale });
  } catch (error) {
    if (error instanceof SetupClosedError) return { status: "closed" };
    throw error;
  }

  await getAuth().api.signInMagicLink({
    body: { email: parsed.data.email, callbackURL: `/${locale}` },
    headers: await headers(),
  });
  return { status: "done", email: parsed.data.email };
}
