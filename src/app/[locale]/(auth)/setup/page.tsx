import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { isSetupOpen, isValidSetupToken } from "@/server/setup";
import { SetupForm } from "./setup-form";

// First run of a new installation: /setup?token=<SETUP_TOKEN from .env>.
// Public page (src/proxy.ts), closed for good once a system admin exists.
export default async function SetupPage({
  searchParams,
}: PageProps<"/[locale]/setup">) {
  const t = await getTranslations("Setup");
  const header = await getTranslations("Header");

  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-10"
    >
      <div>
        <p className="mb-6 text-lg font-semibold">{header("appName")}</p>
        <h1 className="mb-2 text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense>
        <SetupStep searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SetupStep({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/setup">["searchParams"];
}) {
  const { token } = await searchParams;
  const t = await getTranslations("Setup");
  const locale = await getLocale();

  if (!(await isSetupOpen(getDb()))) {
    return (
      <div className="flex flex-col gap-4">
        <p>{t("closed")}</p>
        <Link href="/login" className="font-medium underline">
          {t("toLogin")}
        </Link>
      </div>
    );
  }
  if (!process.env.SETUP_TOKEN) {
    return <p className="text-muted">{t("noToken")}</p>;
  }
  const value = typeof token === "string" ? token : undefined;
  if (!isValidSetupToken(value)) {
    return (
      <p
        role="alert"
        className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground"
      >
        {t("invalidToken")}
      </p>
    );
  }

  return (
    <>
      <p className="text-muted">{t("intro")}</p>
      <SetupForm locale={locale} token={value!} />
    </>
  );
}
