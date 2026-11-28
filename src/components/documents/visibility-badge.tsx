import { Chip } from "@heroui/react";
import { useTranslations } from "next-intl";
import type { DocumentVisibility } from "@/db/schema/enums";

/** Marks documents not everybody sees; nothing for "residents". */
export function VisibilityBadge({
  visibility,
}: {
  visibility: DocumentVisibility;
}) {
  const t = useTranslations("Documents");
  if (visibility === "residents") return null;
  return <Chip size="sm">{t(`badge.${visibility}`)}</Chip>;
}
