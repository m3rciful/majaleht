import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentForm } from "@/components/documents/document-form";
import { getDb } from "@/db/client";
import { getUserWithPermission } from "@/server/access";
import { getBuildingRules } from "@/server/building-rules";
import { getCurrentContext } from "@/server/current-building";

// Uploads a document to the current building; the board only (404 for
// others). The action checks again.
export default function NewDocumentPage() {
  const t = useTranslations("Documents");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <NewDocument />
      </Suspense>
    </div>
  );
}

async function NewDocument() {
  const { current } = await getCurrentContext();
  if (
    !current ||
    !(await getUserWithPermission(current.id, "documents.manage"))
  )
    notFound();
  const rules = await getBuildingRules(getDb(), current.id);
  return (
    <DocumentForm
      key={current.id}
      mode="create"
      buildingId={current.id}
      categories={rules.documentCategories}
      cancelHref="/documents"
    />
  );
}
