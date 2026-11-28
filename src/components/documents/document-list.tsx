import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { DOCUMENT_CATEGORIES, isDocumentCategory } from "@/lib/documents";
import type { DocumentSummary } from "@/server/documents";
import { DocumentDate } from "./document-date";
import { FileInfo } from "./file-info";
import { FileLink } from "./file-link";
import { VisibilityBadge } from "./visibility-badge";

/** Documents grouped by category, in the categories' order. */
export function DocumentList({ documents }: { documents: DocumentSummary[] }) {
  const t = useTranslations("Documents");
  if (documents.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted">
        {t("empty")}
      </p>
    );
  }
  // Unknown codes (should not happen) go to "other"
  const groups = DOCUMENT_CATEGORIES.map((category) => ({
    category,
    items: documents.filter((d) =>
      isDocumentCategory(d.category)
        ? d.category === category
        : category === "other",
    ),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-6">
      {groups.map(({ category, items }) => (
        <section
          key={category}
          aria-labelledby={`category-${category}`}
          className="flex flex-col gap-2"
        >
          <h2 id={`category-${category}`} className="text-lg font-semibold">
            {t(`categories.${category}`)}
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {items.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-medium">
                    <Link
                      href={`/documents/${d.id}`}
                      className="hover:underline"
                    >
                      {d.title}
                    </Link>
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                    <DocumentDate version={d.current} />
                    <span>
                      <FileInfo
                        mime={d.current.mime}
                        sizeBytes={d.current.sizeBytes}
                      />
                    </span>
                    {d.versionCount > 1 && (
                      <span>{t("versions", { count: d.versionCount })}</span>
                    )}
                    <VisibilityBadge visibility={d.visibility} />
                  </p>
                </div>
                <FileLink
                  documentId={d.id}
                  fileName={d.current.fileName}
                  mime={d.current.mime}
                  variant="secondary"
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
