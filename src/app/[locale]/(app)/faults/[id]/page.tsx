import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { CommentForm } from "@/components/faults/comment-form";
import { DeleteFaultButton } from "@/components/faults/delete-fault-button";
import { FaultStatusChip } from "@/components/faults/status-chip";
import { StatusForm } from "@/components/faults/status-form";
import { useFaultCategoryName } from "@/components/faults/category-name";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { canSeeFault } from "@/lib/faults";
import {
  getFault,
  getFaultRef,
  getFaultViewer,
  type FaultDetails,
  type FaultHistoryEntry,
} from "@/server/faults";

// One fault report with photos and history. The building comes from the
// report, so a shared link works for everyone who may see it; others get a
// 404. Participants comment; the board sets the status and deletes.
export default function FaultPage({
  params,
}: PageProps<"/[locale]/faults/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FaultView params={params} />
    </Suspense>
  );
}

async function FaultView({
  params,
}: {
  params: PageProps<"/[locale]/faults/[id]">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const ref = await getFaultRef(db, id);
  const viewer = ref ? await getFaultViewer(db, ref.buildingId) : null;
  if (!ref || !viewer || !canSeeFault(viewer.access, viewer.userId, ref))
    notFound();
  const fault = await getFault(db, ref.buildingId, id, viewer);
  if (!fault) notFound();
  const t = await getTranslations("Faults");
  const locale = await getLocale();

  return (
    <article aria-labelledby="fault-title" className="flex flex-col gap-6">
      <div>
        <Link href="/faults" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 id="fault-title" className="text-2xl font-semibold">
            {fault.title}
          </h1>
          <FaultStatusChip status={fault.status} />
        </div>
        <FaultMeta fault={fault} />
      </div>

      <p className="whitespace-pre-line">{fault.description}</p>

      {fault.photos.length > 0 && (
        <ul
          className="grid grid-cols-2 gap-2 sm:grid-cols-3"
          aria-label={t("photos", { count: fault.photos.length })}
        >
          {fault.photos.map((p, i) => {
            const src = `/${locale}/faults/${id}/photos/${p.id}`;
            return (
              <li key={p.id}>
                <a
                  href={src}
                  target="_blank"
                  rel="noopener"
                  aria-label={t("openPhoto", { number: i + 1 })}
                >
                  {/* Served by our own route with an access check; next/image
                      would cache it without one */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={t("photo", { number: i + 1 })}
                    width={p.width}
                    height={p.height}
                    loading="lazy"
                    className="aspect-square w-full rounded-lg object-cover"
                  />
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="history" className="flex flex-col gap-3">
        <h2 id="history" className="text-lg font-semibold">
          {t("history")}
        </h2>
        {fault.history.length === 0 ? (
          <p className="text-muted">{t("historyEmpty")}</p>
        ) : (
          <ol className="divide-y divide-border rounded-xl border border-border bg-surface">
            {fault.history.map((entry) => (
              <HistoryItem
                key={entry.id}
                entry={entry}
                isParticipant={fault.isParticipant}
              />
            ))}
          </ol>
        )}
        {fault.isParticipant ? (
          <CommentForm reportId={id} />
        ) : (
          <p className="text-sm text-muted">{t("participantsOnly")}</p>
        )}
      </section>

      {viewer.canManage && (
        <section aria-labelledby="manage" className="flex flex-col gap-4">
          <h2 id="manage" className="text-lg font-semibold">
            {t("changeStatus")}
          </h2>
          <StatusForm reportId={id} status={fault.status} />
          <div>
            <DeleteFaultButton id={id} title={fault.title} />
          </div>
        </section>
      )}
    </article>
  );
}

function FaultMeta({ fault }: { fault: FaultDetails }) {
  const t = useTranslations("Faults");
  const categoryName = useFaultCategoryName();
  return (
    <>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">{t("place")}</dt>
        <dd>
          {fault.apartmentNumber
            ? t("apartment", { number: fault.apartmentNumber })
            : t("commonAreas")}
          {fault.locationNote && ` · ${fault.locationNote}`}
        </dd>
        <dt className="text-muted">{t("fieldCategory")}</dt>
        <dd>{categoryName(fault.category)}</dd>
      </dl>
      <p className="mt-1 text-sm text-muted">
        {fault.reporterName
          ? t("reportedBy", { date: fault.createdAt, name: fault.reporterName })
          : t("reported", { date: fault.createdAt })}
      </p>
    </>
  );
}

function HistoryItem({
  entry,
  isParticipant,
}: {
  entry: FaultHistoryEntry;
  isParticipant: boolean;
}) {
  const t = useTranslations("Faults");
  const author =
    entry.authorName ??
    (entry.authorIsBoard
      ? t("board")
      : isParticipant
        ? t("formerUser")
        : t("resident"));
  return (
    <li className="flex flex-col gap-1 p-4">
      <p className="flex flex-wrap gap-x-2 text-sm text-muted">
        <span className="font-medium text-foreground">{author}</span>
        {entry.authorName && entry.authorIsBoard && <span>{t("board")}</span>}
        <span>{t("when", { date: entry.createdAt })}</span>
      </p>
      {entry.statusTo && (
        <p className="font-medium">
          {t("statusSet", { status: t(`status.${entry.statusTo}`) })}
        </p>
      )}
      {entry.body && <p className="whitespace-pre-line">{entry.body}</p>}
    </li>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-8 w-2/3 rounded-md" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}
