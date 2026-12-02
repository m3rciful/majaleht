import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { FaultSummary } from "@/server/faults";
import { useFaultCategoryName } from "./category-name";
import { FaultStatusChip } from "./status-chip";

/** Reports, newest first. */
export function FaultList({
  faults,
  empty,
}: {
  faults: FaultSummary[];
  empty: string;
}) {
  const t = useTranslations("Faults");
  const categoryName = useFaultCategoryName();
  if (faults.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted">
        {empty}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
      {faults.map((f) => (
        <li key={f.id} className="flex flex-col gap-1 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={`/faults/${f.id}`}
              className="font-medium hover:underline"
            >
              {f.title}
            </Link>
            <FaultStatusChip status={f.status} />
          </div>
          <p className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-muted">
            <span>
              {f.apartmentNumber
                ? t("apartment", { number: f.apartmentNumber })
                : t("commonAreas")}
            </span>
            <span>{categoryName(f.category)}</span>
            <span>{t("reported", { date: f.createdAt })}</span>
            {f.photoCount > 0 && (
              <span>{t("photos", { count: f.photoCount })}</span>
            )}
            {f.commentCount > 0 && (
              <span>{t("comments", { count: f.commentCount })}</span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
