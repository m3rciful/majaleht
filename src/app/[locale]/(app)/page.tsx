import { buttonVariants, Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AnnouncementList } from "@/components/announcements/announcement-list";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { buildingToday } from "@/lib/announcements";
import {
  getAnnouncementReader,
  listAnnouncements,
} from "@/server/announcements";
import { getCurrentContext } from "@/server/current-building";

// Home: announcements of the current building. Residents see the whole
// building's and their staircase's, until their end date; the board sees
// all and publishes.
export default function Home() {
  const t = useTranslations("Home");
  return (
    <section aria-labelledby="announcements-title">
      <h1 id="announcements-title" className="mb-4 text-2xl font-semibold">
        {t("announcements")}
      </h1>
      <Suspense fallback={<ListSkeleton />}>
        <Announcements />
      </Suspense>
    </section>
  );
}

async function Announcements() {
  const { current } = await getCurrentContext();
  const db = getDb();
  const reader = current ? await getAnnouncementReader(db, current.id) : null;
  const announcements =
    current && reader
      ? await listAnnouncements(db, current.id, reader.scope, buildingToday())
      : [];
  return (
    <div className="flex flex-col gap-4">
      {reader?.canPublish && <NewAnnouncementLink />}
      <AnnouncementList announcements={announcements} />
    </div>
  );
}

function NewAnnouncementLink() {
  const t = useTranslations("Home");
  return (
    <div>
      <Link
        href="/announcements/new"
        className={buttonVariants({ variant: "primary" })}
      >
        {t("newAnnouncement")}
      </Link>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
