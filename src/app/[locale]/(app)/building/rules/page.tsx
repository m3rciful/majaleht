import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getUserWithPermission } from "@/server/access";
import { getBuildingRules } from "@/server/building-rules";
import { getCurrentContext } from "@/server/current-building";
import { listDocumentTitles } from "@/server/documents";
import { RulesForm } from "./rules-form";

// Rules of the current building that the app follows (statutes, house
// rules), for the board. The action checks again.
export default function RulesPage() {
  const t = useTranslations("Rules");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/building" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <Rules />
      </Suspense>
    </div>
  );
}

async function Rules() {
  const t = await getTranslations("Rules");
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "building.manage")))
    notFound();
  const db = getDb();
  const [rules, documents] = await Promise.all([
    getBuildingRules(db, current.id),
    listDocumentTitles(db, current.id),
  ]);
  return (
    <>
      <p className="text-muted">{t("intro", { address: current.address })}</p>
      <RulesForm
        key={current.id}
        buildingId={current.id}
        rules={rules}
        documents={documents}
      />
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
