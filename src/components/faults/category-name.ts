import { useTranslations } from "next-intl";
import { FAULT_CATEGORY_CODES } from "@/lib/building/rules";

const isCode = (c: string): c is (typeof FAULT_CATEGORY_CODES)[number] =>
  (FAULT_CATEGORY_CODES as readonly string[]).includes(c);

/** Name of a fault category: codes are translated, own names shown as typed. */
export function useFaultCategoryName(): (category: string) => string {
  const t = useTranslations("Rules");
  return (category) =>
    isCode(category) ? t(`categories.${category}`) : category;
}
