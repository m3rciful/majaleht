import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FaultForm } from "@/components/faults/fault-form";
import { getDb } from "@/db/client";
import { reportableApartments } from "@/lib/faults";
import { getBuildingRules } from "@/server/building-rules";
import { getCurrentContext } from "@/server/current-building";
import { getFaultViewer, listApartmentChoices } from "@/server/faults";

// A new fault report in the current building: common areas and the
// apartments the user may report for (the board: all). The action checks
// again.
export default function NewFaultPage() {
  const t = useTranslations("Faults");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <NewFault />
      </Suspense>
    </div>
  );
}

async function NewFault() {
  const { current } = await getCurrentContext();
  const db = getDb();
  const viewer = current ? await getFaultViewer(db, current.id) : null;
  if (!current || !viewer) notFound();
  const [rules, all] = await Promise.all([
    getBuildingRules(db, current.id),
    listApartmentChoices(db, current.id),
  ]);
  const apartments = reportableApartments(viewer.access, all);
  if (!viewer.canReportCommon && apartments.length === 0) {
    const t = await getTranslations("Faults");
    return <p className="text-muted">{t("noPlaces")}</p>;
  }
  return (
    <FaultForm
      key={current.id}
      buildingId={current.id}
      canReportCommon={viewer.canReportCommon}
      apartments={apartments}
      categories={rules.faultCategories}
    />
  );
}
