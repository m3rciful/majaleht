import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MeterName } from "@/components/readings/meter-name";
import { SubmissionNote } from "@/components/readings/submission-note";
import { ReadingsForm } from "@/components/readings/readings-form";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { buildingToday } from "@/lib/dates";
import { can } from "@/lib/permissions";
import {
  calendarDate,
  periodDate,
  periodOf,
  residentWindow,
  shiftPeriod,
} from "@/lib/readings";
import { getBuildingAccess } from "@/server/access";
import { getBuildingRules } from "@/server/building-rules";
import { getCurrentContext } from "@/server/current-building";
import { getApartmentReadings, listApartmentsByIds } from "@/server/readings";

// Readings of the user's apartments in the current building: this month's
// form until the deadline (building rules), then the submitted values.
// The board also gets a link to all apartments.
export default function ReadingsPage({
  searchParams,
}: PageProps<"/[locale]/readings">) {
  const t = useTranslations("Readings");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Readings searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Readings({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/readings">["searchParams"];
}) {
  const t = await getTranslations("Readings");
  const format = await getFormatter();
  const locale = await getLocale();
  const { user, current } = await getCurrentContext();
  if (!user || !current)
    return <p className="text-muted">{t("noApartment")}</p>;
  const db = getDb();
  const access = await getBuildingAccess(db, user, current.id);
  const isBoard = can(access, "readings.manage");
  const canExport = can(access, "readings.export");
  const apartments = await listApartmentsByIds(
    db,
    access.memberships
      .filter((m) => can(access, "readings.submit", m.apartmentId))
      .map((m) => m.apartmentId),
  );
  const { apartment: chosen } = await searchParams;
  const apartment = apartments.find((a) => a.id === chosen) ?? apartments[0];

  // The accountant has no overview: the export links are here
  const thisMonth = periodOf(buildingToday());
  const boardLink = isBoard ? (
    <p>
      <Link href="/readings/overview" className="font-medium underline">
        {t("boardLink")}
      </Link>
    </p>
  ) : (
    canExport && (
      <div className="flex flex-col gap-1">
        {[shiftPeriod(thisMonth, -1), thisMonth].map((p) => (
          <a
            key={p}
            href={`/${locale}/readings/export?period=${p}`}
            className="font-medium underline"
          >
            {t("exportLink", { month: periodDate(p) })}
          </a>
        ))}
        <p className="text-sm text-muted">{t("exportHint")}</p>
      </div>
    )
  );
  if (!apartment) {
    return (
      <>
        {boardLink}
        <p className="text-muted">{t("noApartment")}</p>
      </>
    );
  }

  const rules = await getBuildingRules(db, current.id);
  const window = residentWindow(buildingToday(), rules.readingsDeadlineDay);
  const { meters, submission } = await getApartmentReadings(
    db,
    apartment.id,
    window.period,
  );

  return (
    <>
      {boardLink}
      {apartments.length > 1 && (
        <nav aria-label={t("chooseApartment")}>
          <ul className="flex flex-wrap gap-2">
            {apartments.map((a) => (
              <li key={a.id}>
                <Link
                  href={{ pathname: "/readings", query: { apartment: a.id } }}
                  aria-current={a.id === apartment.id ? "page" : undefined}
                  className="inline-block rounded-full border border-border px-3 py-1 text-sm aria-[current=page]:border-foreground aria-[current=page]:font-semibold"
                >
                  {t("apartment", { number: a.number })}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <section
        aria-labelledby="apartment-title"
        className="flex flex-col gap-4"
      >
        <h2 id="apartment-title" className="text-lg font-semibold">
          {t("apartment", { number: apartment.number })}
        </h2>
        <p className="rounded-lg bg-surface-secondary px-3 py-2">
          {window.open ? (
            <>
              {t("open", {
                month: periodDate(window.period),
                deadline: calendarDate(window.deadline),
              })}{" "}
              {t("daysLeft", { days: window.daysLeft })}
            </>
          ) : (
            t("closed", {
              month: periodDate(window.period),
              next: periodDate(window.nextPeriod),
              opensOn: calendarDate(window.opensOn),
            })
          )}
        </p>
        <p className="text-sm text-muted">
          <SubmissionNote submission={submission} />
        </p>

        {meters.length === 0 ? (
          <p className="text-muted">{t("noMeters")}</p>
        ) : window.open ? (
          <ReadingsForm
            key={`${apartment.id}-${window.period}`}
            apartmentId={apartment.id}
            period={window.period}
            meters={meters}
            submitted={submission !== null}
          />
        ) : (
          <dl className="flex flex-col divide-y divide-border rounded-xl border border-border">
            {meters.map((m) => (
              <div key={m.id} className="flex justify-between gap-3 px-4 py-3">
                <dt>
                  <MeterName meter={m} />
                </dt>
                <dd className="font-medium">
                  {m.current === null ? "—" : format.number(m.current)}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p>
          <Link
            href={`/readings/history/${apartment.id}`}
            className="font-medium underline"
          >
            {t("historyLink")}
          </Link>
        </p>
      </section>
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-6 w-40 rounded-md" />
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
