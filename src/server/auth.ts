// Authentication (Better Auth): sign-in with a link sent by e-mail.
// Registration is closed: links go only to existing, active users.
// Created lazily on first use: `next build` imports this module without a
// database (see CLAUDE.md).
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { hasLocale } from "next-intl";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { routing, type AppLocale } from "@/i18n/routing";
import { AUTH_COOKIE_PREFIX } from "@/lib/auth-cookie";
import { renderLoginLinkEmail } from "@/lib/email/login-link";
import { findLoginRecipient } from "./login";
import { sendMail } from "./mail";

const LINK_MINUTES = 15;
const DAY = 60 * 60 * 24;

function createAuth() {
  return betterAuth({
    appName: "KÜ portal",
    baseURL: process.env.APP_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema,
      usePlural: true,
    }),
    emailAndPassword: { enabled: false },
    user: {
      // Our own columns; `input: false`: never set from a sign-in request
      additionalFields: {
        phone: { type: "string", required: false, input: false },
        locale: { type: "string", required: false, input: false },
        isSystemAdmin: { type: "boolean", required: false, input: false },
        isActive: { type: "boolean", required: false, input: false },
      },
    },
    session: {
      // Residents mostly use a phone: stay signed in for a month of use
      expiresIn: 30 * DAY,
      updateAge: DAY,
    },
    advanced: {
      cookiePrefix: AUTH_COOKIE_PREFIX,
      database: { generateId: () => crypto.randomUUID() },
    },
    telemetry: { enabled: false },
    plugins: [
      magicLink({
        expiresIn: LINK_MINUTES * 60,
        disableSignUp: true,
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          const recipient = await findLoginRecipient(getDb(), email);
          if (!recipient) return; // unknown or deactivated: send nothing
          const mail = renderLoginLinkEmail({
            locale: linkLocale(url, recipient.locale),
            url,
            minutes: LINK_MINUTES,
          });
          await sendMail({ to: email, ...mail });
        },
      }),
      nextCookies(), // must be the last plugin
    ],
  });
}

/** E-mail language: the page the link was requested from, else the user's. */
function linkLocale(url: string, userLocale: string): AppLocale {
  const callback = new URL(url).searchParams.get("callbackURL") ?? "";
  const fromPage = callback.split("/")[1];
  if (hasLocale(routing.locales, fromPage)) return fromPage;
  return hasLocale(routing.locales, userLocale)
    ? userLocale
    : routing.defaultLocale;
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as { __kuAuth?: Auth };

export function getAuth(): Auth {
  globalForAuth.__kuAuth ??= createAuth();
  return globalForAuth.__kuAuth;
}
