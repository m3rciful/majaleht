import { useTranslations } from "next-intl";
import type { DocumentVersion } from "@/server/documents";

/** The edition's own date if known, otherwise when it was uploaded. */
export function DocumentDate({ version }: { version: DocumentVersion }) {
  const t = useTranslations("Documents");
  return (
    <span>
      {version.documentDate
        ? t("dated", { date: new Date(`${version.documentDate}T12:00:00Z`) })
        : t("uploaded", { date: version.createdAt })}
    </span>
  );
}
