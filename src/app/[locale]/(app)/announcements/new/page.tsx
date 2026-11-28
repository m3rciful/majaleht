import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnnouncementForm } from "@/components/announcements/announcement-form";
import { getDb } from "@/db/client";
import { getUserWithPermission } from "@/server/access";
import { getBuildingStaircases } from "@/server/announcements";
import { getCurrentContext } from "@/server/current-building";

// A new announcement in the current building; the board only (404 for
// others). The action checks again.
export default function NewAnnouncementPage() {
  const t = useTranslations("Announcements");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <NewAnnouncement />
      </Suspense>
    </div>
  );
}

async function NewAnnouncement() {
  const { current } = await getCurrentContext();
  if (
    !current ||
    !(await getUserWithPermission(current.id, "announcements.publish"))
  )
    notFound();
  const staircases = await getBuildingStaircases(getDb(), current.id);
  return (
    <AnnouncementForm
      key={current.id}
      buildingId={current.id}
      staircases={staircases}
      cancelHref="/"
    />
  );
}
