import { Chip, Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { buildingToday } from "@/lib/dates";
import {
  chosenPeriod,
  periodDate,
  periodOf,
  shiftPeriod,
} from "@/lib/readings";
import { getUserWithPermission } from "@/server/access";
import { getCurrentContext } from "@/server/current-building";
import { getReadingsOverview, type OverviewApartment } from "@/server/readings";

// Who has submitted readings for a month, by staircase; the board only
// (404 for others). Each apartment opens the paper form entry.
export default function ReadingsOverviewPage({
  searchParams,
}: PageProps<"/[locale]/readings/overview">) {
  const t = useTranslations("Readings");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/readings" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">{t("overviewTitle")}</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Overview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Overview({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/readings/overview">["searchParams"];
}) {
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "readings.manage")))
    notFound();
  const t = await getTranslations("Readings");
  const locale = await getLocale();
  const thisMonth = periodOf(buildingToday());
  const period = chosenPeriod((await searchParams).period, thisMonth);
  const staircases = await getReadingsOverview(getDb(), current.id, period);
  const active = staircases.flatMap((s) =>
    s.apartments.filter((a) => a.status !== "vacant"),
  );
  const submitted = active.filter((a) => a.submission).length;
  const previous = shiftPeriod(period, -1);
  const next = shiftPeriod(period, 1);

  return (
    <>
      <nav
        aria-label={t("overviewTitle")}
        className="flex items-center justify-between gap-3"
      >
        <Link
          href={{ pathname: "/readings/overview", query: { period: previous } }}
          className="font-medium underline"
        >
          {t("prevMonth")}
        </Link>
        {next <= thisMonth && (
          <Link
            href={{ pathname: "/readings/overview", query: { period: next } }}
            className="font-medium underline"
          >
            {t("nextMonth")}
          </Link>
        )}
      </nav>
      <div className="flex flex-col gap-1">
        <a
          href={`/${locale}/readings/export?period=${period}`}
          className="font-medium underline"
        >
          {t("exportLink", { month: periodDate(period) })}
        </a>
        <p className="text-sm text-muted">{t("exportHint")}</p>
        <Link href="/readings/import" className="font-medium underline">
          {t("importLink")}
        </Link>
      </div>
      <p>
        {t("summary", {
          submitted,
          total: active.length,
          month: periodDate(period),
        })}
      </p>
      {staircases.map((s) => (
        <section
          key={s.id}
          aria-labelledby={`staircase-${s.number}`}
          className="flex flex-col gap-2"
        >
          <h2
            id={`staircase-${s.number}`}
            className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold"
          >
            {t("staircase", { number: s.number })}
            <span className="text-sm font-normal text-muted">
              {t("missing", { count: s.missing })}
            </span>
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {s.apartments.map((a) => (
              <li key={a.id}>
                <Link
                  href={{
                    pathname: `/readings/apartments/${a.id}`,
                    query: { period },
                  }}
                  className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2 hover:bg-surface"
                >
                  <span className="font-medium">
                    {t("apartment", { number: a.number })}
                  </span>
                  <Status apartment={a} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Status({ apartment: a }: { apartment: OverviewApartment }) {
  const t = useTranslations("Readings");
  if (a.submission) {
    return (
      <Chip size="sm" color="success">
        {a.submission.channel === "paper"
          ? t("statusPaper")
          : a.submission.channel === "import"
            ? t("statusImport")
            : t("statusApp")}
      </Chip>
    );
  }
  if (a.status === "vacant") return <Chip size="sm">{t("statusVacant")}</Chip>;
  return (
    <Chip size="sm" color="warning">
      {t("statusMissing")}
    </Chip>
  );
}
