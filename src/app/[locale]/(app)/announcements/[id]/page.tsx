import { buttonVariants, Skeleton } from "@heroui/react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AnnouncementMeta } from "@/components/announcements/announcement-meta";
import { DeleteAnnouncementButton } from "@/components/announcements/delete-announcement-button";
import { Markdown } from "@/components/markdown";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { buildingToday } from "@/lib/announcements";
import {
  getAnnouncement,
  getAnnouncementBuildingId,
  getAnnouncementReader,
} from "@/server/announcements";

// One announcement in full. The building comes from the announcement, not
// from the current-building cookie, so a shared link works for every
// building the reader belongs to. Others get a 404.
export default function AnnouncementPage({
  params,
}: PageProps<"/[locale]/announcements/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AnnouncementView params={params} />
    </Suspense>
  );
}

async function AnnouncementView({
  params,
}: {
  params: PageProps<"/[locale]/announcements/[id]">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const buildingId = await getAnnouncementBuildingId(db, id);
  const reader = buildingId
    ? await getAnnouncementReader(db, buildingId)
    : null;
  const announcement =
    buildingId && reader
      ? await getAnnouncement(db, buildingId, id, reader.scope, buildingToday())
      : null;
  if (!reader || !announcement) notFound();
  const t = await getTranslations("Announcements");

  return (
    <article
      aria-labelledby="announcement-title"
      className="flex flex-col gap-4"
    >
      <div>
        <Link href="/" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 id="announcement-title" className="mt-3 text-2xl font-semibold">
          {announcement.title}
        </h1>
      </div>
      <AnnouncementMeta announcement={announcement} />
      {announcement.isExpired && (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          {t("expiredHint")}
        </p>
      )}
      <Markdown>{announcement.body}</Markdown>
      {reader.canPublish && (
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <Link
            href={`/announcements/${id}/edit`}
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            {t("edit")}
          </Link>
          <DeleteAnnouncementButton id={id} title={announcement.title} />
        </div>
      )}
    </article>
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
