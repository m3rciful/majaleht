import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Next.js 16 proxy (formerly middleware): adds the locale to URLs without one.
export default createMiddleware(routing);

export const config = {
  // Everything except API routes, Next.js internals and files with a dot
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
