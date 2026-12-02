"use client";

import { useLocale, useTranslations } from "next-intl";
import { ConfirmButton } from "@/components/confirm-button";
import type { AppLocale } from "@/i18n/routing";
import { deleteFaultAction } from "@/server/actions/faults";

/** Deletes a report with its photos after asking, then shows the list. */
export function DeleteFaultButton({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  const t = useTranslations("Faults");
  const locale = useLocale() as AppLocale;
  return (
    <ConfirmButton
      heading={t("deleteHeading")}
      body={t("deleteBody", { title })}
      confirm={t("delete")}
      action={() => deleteFaultAction(id, locale)}
    >
      {t("delete")}
    </ConfirmButton>
  );
}
