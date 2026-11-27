import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

// 404 inside a locale, e.g. when a page calls notFound()
export default function NotFound() {
  const t = useTranslations("NotFound");
  return (
    <main id="main" className="mx-auto w-full max-w-md px-4 py-10">
      <h1 className="mb-2 text-2xl font-semibold">{t("title")}</h1>
      <p className="mb-6 text-muted">{t("description")}</p>
      <Link href="/" className="text-accent underline">
        {t("home")}
      </Link>
    </main>
  );
}
