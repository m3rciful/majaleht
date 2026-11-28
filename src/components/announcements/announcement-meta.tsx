import { Chip } from "@heroui/react";
import { useTranslations } from "next-intl";
import type { Announcement } from "@/server/announcements";

/** Date, author and chips (pinned, staircase, end date) of an announcement. */
export function AnnouncementMeta({
  announcement: a,
}: {
  announcement: Announcement;
}) {
  const t = useTranslations("Announcements");
  // visibleUntil is a calendar date: noon UTC is the same day in Tallinn
  const until =
    a.visibleUntil === null ? null : new Date(`${a.visibleUntil}T12:00:00Z`);
  const chips = a.isPinned || a.staircaseNumber !== null || until !== null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">
        {a.authorName
          ? t("publishedBy", { date: a.publishedAt, author: a.authorName })
          : t("published", { date: a.publishedAt })}
      </p>
      {chips && (
        <div className="flex flex-wrap gap-2">
          {a.isPinned && <Chip size="sm">{t("pinned")}</Chip>}
          {a.staircaseNumber !== null && (
            <Chip size="sm">
              {t("staircase", { number: a.staircaseNumber })}
            </Chip>
          )}
          {a.isExpired ? (
            <Chip size="sm">{t("expired")}</Chip>
          ) : (
            until && <Chip size="sm">{t("visibleUntil", { date: until })}</Chip>
          )}
        </div>
      )}
    </div>
  );
}
