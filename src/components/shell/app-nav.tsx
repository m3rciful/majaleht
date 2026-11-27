"use client";

import {
  FileText,
  House,
  Person,
  Speedometer,
  Wrench,
} from "@gravity-ui/icons";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link, usePathname } from "@/i18n/navigation";

const items = [
  { href: "/", key: "home", Icon: House },
  { href: "/readings", key: "readings", Icon: Speedometer },
  { href: "/faults", key: "faults", Icon: Wrench },
  { href: "/documents", key: "documents", Icon: FileText },
  { href: "/profile", key: "profile", Icon: Person },
] as const;

function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}

type Variant = "bottom" | "side";

/**
 * Main navigation. `bottom`: tab bar on phones (hidden from md up);
 * `side`: sidebar on larger screens. Only one is visible (and in the
 * accessibility tree) at a time.
 *
 * Under a dynamic param not known at build time (e.g. an apartment id) the
 * pathname is request data (cacheComponents): the prerendered shell shows the
 * links without an active one until it is known.
 */
export function AppNav({ variant }: { variant: Variant }) {
  return (
    <Suspense fallback={<NavLinks variant={variant} pathname={null} />}>
      <ActiveNav variant={variant} />
    </Suspense>
  );
}

function ActiveNav({ variant }: { variant: Variant }) {
  return <NavLinks variant={variant} pathname={usePathname()} />;
}

function NavLinks({
  variant,
  pathname,
}: {
  variant: Variant;
  pathname: string | null;
}) {
  const t = useTranslations("Nav");

  if (variant === "bottom") {
    return (
      <nav
        aria-label={t("label")}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {items.map(({ href, key, Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-xs ${
                    active ? "font-semibold text-foreground" : "text-muted"
                  }`}
                >
                  {/* Accent only on the icon and the bar: small accent-colored
                      text does not reach WCAG AA contrast */}
                  {active && (
                    <span
                      aria-hidden
                      className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent"
                    />
                  )}
                  <Icon
                    aria-hidden
                    width={22}
                    height={22}
                    className={active ? "text-accent" : undefined}
                  />
                  <span className="max-w-full truncate">{t(key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={t("label")} className="hidden md:block">
      <ul className="flex flex-col gap-1">
        {items.map(({ href, key, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
                  active
                    ? "bg-accent-soft font-medium text-accent-soft-foreground"
                    : "text-foreground hover:bg-default"
                }`}
              >
                <Icon aria-hidden width={20} height={20} />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
