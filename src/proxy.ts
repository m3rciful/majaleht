import { getSessionCookie } from "better-auth/cookies";
import { hasLocale } from "next-intl";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { AUTH_COOKIE_PREFIX } from "./lib/auth-cookie";

// Next.js 16 proxy (formerly middleware):
// 1. adds the locale to URLs without one (next-intl);
// 2. sends visitors without a session cookie to the sign-in page.
// The cookie check is only a fast redirect; pages verify the session itself
// (getCurrentUser in src/server/session.ts).

const intl = createMiddleware(routing);

/** Pages that work without signing in (path after the locale). */
const PUBLIC_PATHS = ["/login", "/setup", "/invite"];

export default function proxy(request: NextRequest) {
  const [, locale, ...rest] = request.nextUrl.pathname.split("/");
  if (hasLocale(routing.locales, locale)) {
    const path = `/${rest.join("/")}`;
    const isPublic = PUBLIC_PATHS.some(
      (p) => path === p || path.startsWith(`${p}/`),
    );
    if (
      !isPublic &&
      !getSessionCookie(request, { cookiePrefix: AUTH_COOKIE_PREFIX })
    ) {
      return NextResponse.redirect(new URL(`/${locale}/login`, request.url));
    }
  }
  return intl(request);
}

export const config = {
  // Everything except API routes, Next.js internals and files with a dot
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
