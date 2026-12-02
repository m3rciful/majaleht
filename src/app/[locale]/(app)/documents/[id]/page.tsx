import { buttonVariants, Skeleton } from "@heroui/react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { DeleteDocumentButton } from "@/components/documents/delete-document-button";
import { DocumentDate } from "@/components/documents/document-date";
import { FileInfo } from "@/components/documents/file-info";
import { FileLink } from "@/components/documents/file-link";
import { VersionForm } from "@/components/documents/version-form";
import { VisibilityBadge } from "@/components/documents/visibility-badge";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { isDocumentCategory } from "@/lib/documents";
import {
  getDocument,
  getDocumentBuildingId,
  getDocumentReader,
  type DocumentVersion,
} from "@/server/documents";

// One document with its versions (newest = current). The building comes
// from the document, so a shared link works for everyone who may read it;
// others get a 404. The board uploads new versions, edits and deletes.
export default function DocumentPage({
  params,
}: PageProps<"/[locale]/documents/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DocumentView params={params} />
    </Suspense>
  );
}

async function DocumentView({
  params,
}: {
  params: PageProps<"/[locale]/documents/[id]">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const buildingId = await getDocumentBuildingId(db, id);
  const reader = buildingId ? await getDocumentReader(db, buildingId) : null;
  const document =
    buildingId && reader
      ? await getDocument(db, buildingId, id, reader.visibilities)
      : null;
  if (!reader || !document) notFound();
  const t = await getTranslations("Documents");
  const category = isDocumentCategory(document.category)
    ? t(`categories.${document.category}`)
    : document.category;

  return (
    <article aria-labelledby="document-title" className="flex flex-col gap-6">
      <div>
        <Link href="/documents" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 id="document-title" className="mt-3 text-2xl font-semibold">
          {document.title}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
          <span>{category}</span>
          <VisibilityBadge visibility={document.visibility} />
        </p>
      </div>

      <section aria-labelledby="versions" className="flex flex-col gap-2">
        <h2 id="versions" className="text-lg font-semibold">
          {t("history")}
        </h2>
        <ol className="divide-y divide-border rounded-xl border border-border bg-surface">
          {document.versions.map((v, i) => (
            <VersionItem
              key={v.id}
              documentId={id}
              version={v}
              isCurrent={i === 0}
              currentLabel={t("current")}
              uploadedBy={
                v.uploadedByName
                  ? t("uploadedBy", {
                      date: v.createdAt,
                      name: v.uploadedByName,
                    })
                  : t("uploaded", { date: v.createdAt })
              }
            />
          ))}
        </ol>
      </section>

      {reader.canManage && (
        <>
          <div className="border-t border-border pt-6">
            <VersionForm documentId={id} />
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Link
              href={`/documents/${id}/edit`}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              {t("edit")}
            </Link>
            <DeleteDocumentButton id={id} title={document.title} />
          </div>
        </>
      )}
    </article>
  );
}

function VersionItem({
  documentId,
  version,
  isCurrent,
  currentLabel,
  uploadedBy,
}: {
  documentId: string;
  version: DocumentVersion;
  isCurrent: boolean;
  currentLabel: string;
  uploadedBy: string;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-medium">
          <DocumentDate version={version} />
          {isCurrent && (
            <span className="ms-2 text-sm font-normal text-muted">
              {currentLabel}
            </span>
          )}
        </p>
        {version.note && <p className="text-sm">{version.note}</p>}
        <p className="text-sm break-all text-muted">
          {version.fileName} ·{" "}
          <FileInfo mime={version.mime} sizeBytes={version.sizeBytes} />
        </p>
        <p className="text-sm text-muted">{uploadedBy}</p>
      </div>
      <FileLink
        documentId={documentId}
        versionId={isCurrent ? undefined : version.id}
        fileName={version.fileName}
        mime={version.mime}
        variant={isCurrent ? "primary" : "secondary"}
      />
    </li>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-32 rounded-md" />
      <Skeleton className="h-8 w-64 rounded-md" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}
