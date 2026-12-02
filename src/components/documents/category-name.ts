import { useTranslations } from "next-intl";
import { isDocumentCategory } from "@/lib/documents";

/** Name of a document category: codes are translated, own names shown as typed. */
export function useDocumentCategoryName(): (category: string) => string {
  const t = useTranslations("Documents");
  return (category) =>
    isDocumentCategory(category) ? t(`categories.${category}`) : category;
}
