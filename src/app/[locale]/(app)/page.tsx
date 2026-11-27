import { useTranslations } from "next-intl";

// Home: announcements of the current building (phase 2). Empty for now.
export default function Home() {
  const t = useTranslations("Home");
  return (
    <section aria-labelledby="announcements-title">
      <h1 id="announcements-title" className="mb-4 text-2xl font-semibold">
        {t("announcements")}
      </h1>
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted">
        {t("noAnnouncements")}
      </p>
    </section>
  );
}
