import type { Metadata } from "next";
import { themeScript } from "@/lib/theme";
import "./globals.css";

// 404 for URLs that match no route at all (e.g. an unknown locale). It renders
// without the [locale] layout, so the language is unknown: all three are shown.
// The theme script is repeated here (see src/app/[locale]/layout.tsx).
export const metadata: Metadata = {
  title: "404",
};

const texts = [
  { lang: "en", title: "Page not found", home: "Home page" },
  { lang: "et", title: "Lehte ei leitud", home: "Avaleht" },
  { lang: "ru", title: "Страница не найдена", home: "На главную" },
] as const;

export default function GlobalNotFound() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-background text-foreground">
        <main className="mx-auto max-w-md px-4 py-10">
          {texts.map((t) => (
            <section key={t.lang} lang={t.lang} className="mb-6">
              <h1 className="text-xl font-semibold">{t.title}</h1>
              <a href={`/${t.lang}`} className="text-link underline">
                {t.home}
              </a>
            </section>
          ))}
        </main>
      </body>
    </html>
  );
}
