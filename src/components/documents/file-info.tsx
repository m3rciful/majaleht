import { useFormatter, useTranslations } from "next-intl";
import { fileTypeLabel } from "@/lib/documents";

/** "PDF · 1.2 MB" */
export function FileInfo({
  mime,
  sizeBytes,
}: {
  mime: string;
  sizeBytes: number;
}) {
  const t = useTranslations("Documents");
  const format = useFormatter();
  const mb = sizeBytes / (1024 * 1024);
  const size =
    mb >= 1
      ? format.number(mb, {
          style: "unit",
          unit: "megabyte",
          maximumFractionDigits: 1,
        })
      : format.number(Math.max(1, Math.round(sizeBytes / 1024)), {
          style: "unit",
          unit: "kilobyte",
        });
  return <>{t("fileInfo", { type: fileTypeLabel(mime), size })}</>;
}
