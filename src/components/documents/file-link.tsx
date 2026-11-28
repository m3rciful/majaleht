import { buttonVariants } from "@heroui/react";
import { useLocale, useTranslations } from "next-intl";
import { opensInBrowser } from "@/lib/documents";

/**
 * Opens (PDF) or downloads a version of a document. A plain link: the file
 * comes from a route handler, not a page.
 */
export function FileLink({
  documentId,
  versionId,
  fileName,
  mime,
  variant = "primary",
}: {
  documentId: string;
  /** Omit for the current version. */
  versionId?: string;
  fileName: string;
  mime: string;
  variant?: "primary" | "secondary";
}) {
  const t = useTranslations("Documents");
  const locale = useLocale();
  const query = versionId ? `?version=${versionId}` : "";
  const opens = opensInBrowser(mime);
  return (
    <a
      href={`/${locale}/documents/${documentId}/file${query}`}
      aria-label={t(opens ? "openLabel" : "downloadLabel", { name: fileName })}
      className={buttonVariants({ variant, size: "sm" })}
      {...(opens ? {} : { download: fileName })}
    >
      {t(opens ? "open" : "download")}
    </a>
  );
}
