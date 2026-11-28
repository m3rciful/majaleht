import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AnnouncementForm } from "@/components/announcements/announcement-form";
import { getDb } from "@/db/client";
import { buildingToday } from "@/lib/announcements";
import {
  getAnnouncement,
  getAnnouncementBuildingId,
  getAnnouncementReader,
  getBuildingStaircases,
} from "@/server/announcements";

// Edits an announcement; the board of its building only (404 for others).
export default function EditAnnouncementPage({
  params,
}: PageProps<"/[locale]/announcements/[id]/edit">) {
  const t = useTranslations("Announcements");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("editTitle")}</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <EditAnnouncement params={params} />
      </Suspense>
    </div>
  );
}

async function EditAnnouncement({
  params,
}: {
  params: PageProps<"/[locale]/announcements/[id]/edit">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const buildingId = await getAnnouncementBuildingId(db, id);
  const reader = buildingId
    ? await getAnnouncementReader(db, buildingId)
    : null;
  if (!buildingId || !reader?.canPublish) notFound();
  const [announcement, staircases] = await Promise.all([
    getAnnouncement(db, buildingId, id, reader.scope, buildingToday()),
    getBuildingStaircases(db, buildingId),
  ]);
  if (!announcement) notFound();
  return (
    <AnnouncementForm
      buildingId={buildingId}
      id={id}
      staircases={staircases}
      initial={{
        title: announcement.title,
        body: announcement.body,
        staircaseId: announcement.staircaseId ?? "",
        isPinned: announcement.isPinned,
        visibleUntil: announcement.visibleUntil ?? "",
      }}
      cancelHref={`/announcements/${id}`}
    />
  );
}
