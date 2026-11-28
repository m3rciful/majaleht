import { useTranslations } from "next-intl";
import { Markdown } from "@/components/markdown";
import { Link } from "@/i18n/navigation";
import type { Announcement } from "@/server/announcements";
import { AnnouncementMeta } from "./announcement-meta";

/** Announcements as cards; long texts are cut, the title opens the full one. */
export function AnnouncementList({
  announcements,
}: {
  announcements: Announcement[];
}) {
  const t = useTranslations("Home");
  if (announcements.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted">
        {t("noAnnouncements")}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {announcements.map((a) => (
        <li key={a.id}>
          <article
            aria-labelledby={`announcement-${a.id}`}
            className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
          >
            <h2 id={`announcement-${a.id}`} className="text-lg font-semibold">
              <Link href={`/announcements/${a.id}`} className="hover:underline">
                {a.title}
              </Link>
            </h2>
            <AnnouncementMeta announcement={a} />
            {/* Long texts fade out at the cut (fixed lengths: short texts are
                not touched); the full text is on its own page */}
            <div className="max-h-40 overflow-hidden [mask-image:linear-gradient(to_bottom,black_7rem,transparent_10rem)]">
              <Markdown>{a.body}</Markdown>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}
