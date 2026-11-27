import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { apartmentsToCsv } from "@/lib/building/import";
import { getUserWithPermission } from "@/server/access";
import { listBuildingApartments } from "@/server/apartments";
import { getCurrentContext } from "@/server/current-building";
import { ImportForm } from "./import-form";

// Import rooms, areas and shares of the current building's apartments from a
// CSV or Excel file, for the board. The actions check again.
export default function ImportPage() {
  const t = useTranslations("Import");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/building" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <Import />
      </Suspense>
    </div>
  );
}

async function Import() {
  const t = await getTranslations("Import");
  const locale = await getLocale();
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "building.manage")))
    notFound();

  const stairs = await listBuildingApartments(getDb(), current.id);
  const rows = stairs
    .flatMap((s) => s.apartments)
    .sort((a, b) =>
      a.number.localeCompare(b.number, undefined, { numeric: true }),
    );
  const csv = apartmentsToCsv(rows, locale !== "en");

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="text-muted">{t("intro")}</p>
        <p>
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
            download="apartments.csv"
            className="font-medium underline"
          >
            {t("template")}
          </a>
        </p>
        <p className="text-sm text-muted">{t("templateHint")}</p>
      </div>
      <ImportForm key={current.id} buildingId={current.id} />
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}
