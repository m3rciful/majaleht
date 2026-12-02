import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { DocumentForm } from "@/components/documents/document-form";
import { getDb } from "@/db/client";
import { documentCategoryOptions } from "@/lib/documents";
import { getBuildingRules } from "@/server/building-rules";
import {
  getDocument,
  getDocumentBuildingId,
  getDocumentReader,
} from "@/server/documents";

// Title, category and visibility of a document; the board of its building
// only (404 for others).
export default function EditDocumentPage({
  params,
}: PageProps<"/[locale]/documents/[id]/edit">) {
  const t = useTranslations("Documents");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("editTitle")}</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <EditDocument params={params} />
      </Suspense>
    </div>
  );
}

async function EditDocument({
  params,
}: {
  params: PageProps<"/[locale]/documents/[id]/edit">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const buildingId = await getDocumentBuildingId(db, id);
  const reader = buildingId ? await getDocumentReader(db, buildingId) : null;
  if (!buildingId || !reader?.canManage) notFound();
  const document = await getDocument(db, buildingId, id, reader.visibilities);
  if (!document) notFound();
  const rules = await getBuildingRules(db, buildingId);
  return (
    <DocumentForm
      mode="edit"
      documentId={id}
      categories={documentCategoryOptions(
        rules.documentCategories,
        document.category,
      )}
      initial={{
        title: document.title,
        category: document.category,
        visibility: document.visibility,
      }}
      cancelHref={`/documents/${id}`}
    />
  );
}
