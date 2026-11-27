import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AppNav } from "@/components/shell/app-nav";
import {
  BuildingHeader,
  HeaderTitle,
} from "@/components/shell/building-header";
import { routing } from "@/i18n/routing";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Prerender every locale; unknown ones end in notFound() (src/i18n/request.ts)
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return { title: t("title"), description: t("description") };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// App shell: sidebar from md up, header with the current building, page
// content, bottom tab bar on phones. Only the header reads per-user data, so
// the rest is prerendered.
export default async function LocaleLayout({
  children,
}: LayoutProps<"/[locale]">) {
  const locale = await getLocale();
  const t = await getTranslations("Nav");
  const header = await getTranslations("Header");

  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">
        <NextIntlClientProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
          >
            {t("skipToContent")}
          </a>
          <div className="md:flex">
            <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:gap-6 md:border-r md:border-border md:p-4">
              <p className="px-3 text-lg font-semibold">{header("appName")}</p>
              <AppNav variant="side" />
            </aside>
            <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-30 border-b border-border bg-background px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3">
                <Suspense fallback={<HeaderTitle />}>
                  <BuildingHeader />
                </Suspense>
              </header>
              <main
                id="main"
                className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6"
              >
                {children}
              </main>
            </div>
          </div>
          <AppNav variant="bottom" />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
