import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

// Sign-in with a link by e-mail. Public page (src/proxy.ts); no app shell.
export default async function LoginPage({
  searchParams,
}: PageProps<"/[locale]/login">) {
  const t = await getTranslations("Login");
  const header = await getTranslations("Header");
  const locale = await getLocale();

  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-10"
    >
      <div>
        <p className="mb-6 text-lg font-semibold">{header("appName")}</p>
        <h1 className="mb-2 text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted">{t("intro")}</p>
      </div>
      <Suspense>
        <LinkError searchParams={searchParams} />
      </Suspense>
      <LoginForm locale={locale} />
      <p className="text-sm text-muted">{t("closed")}</p>
    </main>
  );
}

/** Shown after an expired or used link (Better Auth adds ?error=…). */
async function LinkError({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/login">["searchParams"];
}) {
  const { error } = await searchParams;
  if (!error) return null;
  const t = await getTranslations("Login");
  return (
    <p
      role="alert"
      className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground"
    >
      {t("linkError")}
    </p>
  );
}
