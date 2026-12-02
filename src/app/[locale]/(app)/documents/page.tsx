import { buttonVariants, Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { DocumentList } from "@/components/documents/document-list";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getBuildingRules } from "@/server/building-rules";
import { getCurrentContext } from "@/server/current-building";
import { getDocumentReader, listDocuments } from "@/server/documents";

// Documents of the current building by category. Everybody of the building
// sees those for residents, owners also those for owners, the board all;
// the board uploads.
export default function DocumentsPage() {
  const t = useTranslations("Documents");
  return (
    <section aria-labelledby="documents-title" className="flex flex-col gap-4">
      <div>
        <h1 id="documents-title" className="text-2xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-1 text-muted">{t("intro")}</p>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Documents />
      </Suspense>
    </section>
  );
}

async function Documents() {
  const { current } = await getCurrentContext();
  const db = getDb();
  const reader = current ? await getDocumentReader(db, current.id) : null;
  const [documents, rules] =
    current && reader
      ? await Promise.all([
          listDocuments(db, current.id, reader.visibilities),
          getBuildingRules(db, current.id),
        ])
      : [[], null];
  return (
    <div className="flex flex-col gap-4">
      {reader?.canManage && <NewDocumentLink />}
      <DocumentList
        categories={rules?.documentCategories ?? []}
        documents={documents}
      />
    </div>
  );
}

function NewDocumentLink() {
  const t = useTranslations("Documents");
  return (
    <div>
      <Link
        href="/documents/new"
        className={buttonVariants({ variant: "primary" })}
      >
        {t("add")}
      </Link>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}
