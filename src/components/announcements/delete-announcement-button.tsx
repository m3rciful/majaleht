"use client";

import { useLocale, useTranslations } from "next-intl";
import { ConfirmButton } from "@/components/confirm-button";
import type { AppLocale } from "@/i18n/routing";
import { deleteAnnouncementAction } from "@/server/actions/announcements";

/** Deletes an announcement after asking, then goes back to the list. */
export function DeleteAnnouncementButton({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  const t = useTranslations("Announcements");
  const locale = useLocale() as AppLocale;
  return (
    <ConfirmButton
      heading={t("deleteHeading")}
      body={t("deleteBody", { title })}
      confirm={t("delete")}
      action={() => deleteAnnouncementAction(id, locale)}
    >
      {t("delete")}
    </ConfirmButton>
  );
}
