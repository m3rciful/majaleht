"use client";

import { useLocale, useTranslations } from "next-intl";
import { ConfirmButton } from "@/components/confirm-button";
import type { AppLocale } from "@/i18n/routing";
import { deleteDocumentAction } from "@/server/actions/documents";

/** Deletes a document with all versions after asking, then shows the list. */
export function DeleteDocumentButton({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  const t = useTranslations("Documents");
  const locale = useLocale() as AppLocale;
  return (
    <ConfirmButton
      heading={t("deleteHeading")}
      body={t("deleteBody", { title })}
      confirm={t("delete")}
      action={() => deleteDocumentAction(id, locale)}
    >
      {t("delete")}
    </ConfirmButton>
  );
}
