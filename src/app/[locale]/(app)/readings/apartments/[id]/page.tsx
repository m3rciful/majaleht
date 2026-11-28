import { Skeleton } from "@heroui/react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ReadingsForm } from "@/components/readings/readings-form";
import { SubmissionNote } from "@/components/readings/submission-note";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { buildingToday } from "@/lib/dates";
import { chosenPeriod, periodDate, periodOf } from "@/lib/readings";
import { getUserWithPermission } from "@/server/access";
import { getApartmentReadings, listApartmentsByIds } from "@/server/readings";

// The board types in a paper form or corrects one apartment's readings for
// a month (`?period=`, default this month). 404 for others.
export default function ApartmentReadingsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/readings/apartments/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ApartmentReadings params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ApartmentReadings({
  params,
  searchParams,
}: Pick<
  PageProps<"/[locale]/readings/apartments/[id]">,
  "params" | "searchParams"
>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [apartment] = await listApartmentsByIds(db, [id]);
  if (
    !apartment ||
    !(await getUserWithPermission(apartment.buildingId, "readings.manage"))
  )
    notFound();
  const t = await getTranslations("Readings");
  const today = buildingToday();
  const period = chosenPeriod((await searchParams).period, periodOf(today));
  const { meters, submission } = await getApartmentReadings(db, id, period);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={{ pathname: "/readings/overview", query: { period } }}
          className="text-sm font-medium underline"
        >
          {t("backToOverview")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">
          {t("apartmentMonth", {
            number: apartment.number,
            month: periodDate(period),
          })}
        </h1>
      </div>
      <p className="text-sm text-muted">
        <SubmissionNote submission={submission} />
      </p>
      <p>{t("boardHint")}</p>
      <p>
        <Link
          href={`/readings/history/${id}`}
          className="font-medium underline"
        >
          {t("historyLink")}
        </Link>
      </p>
      {meters.length === 0 ? (
        <p className="text-muted">{t("noMeters")}</p>
      ) : (
        <ReadingsForm
          key={`${id}-${period}`}
          apartmentId={id}
          period={period}
          meters={meters}
          board={{ readingDate: submission?.readingDate ?? today }}
          submitted={submission !== null}
        />
      )}
    </div>
  );
}
