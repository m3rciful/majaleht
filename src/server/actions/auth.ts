"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { getAuth } from "../auth";

export type LoginLinkState =
  | { status: "idle" }
  | { status: "invalid"; email: string }
  | { status: "sent"; email: string };

/**
 * Sends a sign-in link. Always answers "sent" for a valid address, whether
 * or not it has an account (src/server/login.ts). Server actions have no
 * root params, so the page passes its locale.
 */
export async function requestLoginLink(
  locale: AppLocale,
  _previous: LoginLinkState,
  formData: FormData,
): Promise<LoginLinkState> {
  const raw = String(formData.get("email") ?? "").trim();
  const email = z.email().safeParse(raw.toLowerCase());
  if (!email.success) return { status: "invalid", email: raw };

  await getAuth().api.signInMagicLink({
    body: {
      email: email.data,
      callbackURL: `/${locale}`,
      errorCallbackURL: `/${locale}/login`,
    },
    headers: await headers(),
  });
  return { status: "sent", email: email.data };
}

export async function signOut(locale: AppLocale): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect(`/${locale}/login`);
}
