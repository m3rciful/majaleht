import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { groupByCategory } from "@/lib/documents";
import type { DocumentSummary } from "@/server/documents";
import { useDocumentCategoryName } from "./category-name";
import { DocumentDate } from "./document-date";
import { FileInfo } from "./file-info";
import { FileLink } from "./file-link";
import { VisibilityBadge } from "./visibility-badge";

/** Documents grouped by category, in the building's order of categories. */
export function DocumentList({
  categories,
  documents,
}: {
  categories: readonly string[];
  documents: DocumentSummary[];
}) {
  const t = useTranslations("Documents");
  const categoryName = useDocumentCategoryName();
  if (documents.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted">
        {t("empty")}
      </p>
    );
  }
  const groups = groupByCategory(categories, documents);

  return (
    <div className="flex flex-col gap-6">
      {groups.map(({ category, items }, i) => (
        <section
          key={category}
          aria-labelledby={`category-${i}`}
          className="flex flex-col gap-2"
        >
          <h2 id={`category-${i}`} className="text-lg font-semibold">
            {categoryName(category)}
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
