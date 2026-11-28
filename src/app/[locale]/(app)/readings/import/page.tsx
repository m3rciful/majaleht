import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReadingsImportForm } from "@/components/readings/readings-import-form";
import { Link } from "@/i18n/navigation";
import { getUserWithPermission } from "@/server/access";
import { getCurrentContext } from "@/server/current-building";

// Import old readings (archive of paper forms, the accountant's files) into
// the current building, for the board. The actions check again.
export default function ReadingsImportPage() {
  const t = useTranslations("ReadingsImport");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/readings/overview"
          className="text-sm font-medium underline"
        >
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
        <Import />
      </Suspense>
    </div>
  );
}

async function Import() {
  const t = await getTranslations("ReadingsImport");
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "readings.manage")))
    notFound();
  return (
    <>
      <p className="text-muted">{t("intro")}</p>
      <ReadingsImportForm key={current.id} buildingId={current.id} />
    </>
  );
}
