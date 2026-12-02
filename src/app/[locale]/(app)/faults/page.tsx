import { buttonVariants, Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FaultList } from "@/components/faults/fault-list";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getCurrentContext } from "@/server/current-building";
import { getFaultViewer, listFaults } from "@/server/faults";

// Fault reports of the current building: open ones, or `?show=closed`.
// Everybody sees common-area reports; reports about an apartment only its
// people, the reporter and the board (listFaults).
export default function FaultsPage({
  searchParams,
}: PageProps<"/[locale]/faults">) {
  const t = useTranslations("Faults");
  return (
    <section aria-labelledby="faults-title" className="flex flex-col gap-4">
      <div>
        <h1 id="faults-title" className="text-2xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-1 text-muted">{t("intro")}</p>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Faults searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Faults({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/faults">["searchParams"];
}) {
  const t = await getTranslations("Faults");
  const show = (await searchParams).show === "closed" ? "closed" : "open";
  const { current } = await getCurrentContext();
  const db = getDb();
  const viewer = current ? await getFaultViewer(db, current.id) : null;
  const faults =
    current && viewer ? await listFaults(db, current.id, viewer, show) : [];
  // Board members and residents with an apartment may report somewhere
  const canReport =
    !!viewer &&
    (viewer.canReportCommon ||
      viewer.canManage ||
      viewer.access.memberships.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {canReport && (
        <div>
          <Link
            href="/faults/new"
            className={buttonVariants({ variant: "primary" })}
          >
            {t("add")}
          </Link>
        </div>
      )}
      <nav aria-label={t("show")} className="flex gap-2">
        {(["open", "closed"] as const).map((s) => (
          <Link
            key={s}
            href={s === "open" ? "/faults" : "/faults?show=closed"}
            aria-current={s === show ? "page" : undefined}
            className={buttonVariants({
              variant: s === show ? "secondary" : "ghost",
              size: "sm",
            })}
          >
            {t(s)}
          </Link>
        ))}
      </nav>
      <FaultList
        faults={faults}
        empty={show === "open" ? t("emptyOpen") : t("emptyClosed")}
      />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-10 w-40 rounded-lg" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}
