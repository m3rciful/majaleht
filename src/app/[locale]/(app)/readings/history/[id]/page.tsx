import { Skeleton } from "@heroui/react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ReadingHistory } from "@/components/readings/reading-history";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { can } from "@/lib/permissions";
import { getBuildingAccess } from "@/server/access";
import { getReadingHistory, listApartmentsByIds } from "@/server/readings";
import { getCurrentUser } from "@/server/session";

// All readings of one apartment by month, for its people and the board
// (404 for others).
export default function ReadingHistoryPage({
  params,
}: PageProps<"/[locale]/readings/history/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <History params={params} />
    </Suspense>
  );
}

async function History({
  params,
}: Pick<PageProps<"/[locale]/readings/history/[id]">, "params">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [[apartment], user] = await Promise.all([
    listApartmentsByIds(db, [id]),
    getCurrentUser(),
  ]);
  if (!apartment || !user) notFound();
  const access = await getBuildingAccess(db, user, apartment.buildingId);
  const isMember = access.memberships.some((m) => m.apartmentId === id);
  const isBoard = can(access, "readings.manage");
  if (!isBoard && !isMember) notFound();
  const t = await getTranslations("Readings");
  const history = await getReadingHistory(db, id);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={
            !isMember
              ? `/readings/apartments/${id}`
              : { pathname: "/readings", query: { apartment: id } }
          }
          className="text-sm font-medium underline"
        >
          {!isMember ? t("apartment", { number: apartment.number }) : t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">
          {t("historyTitle", { number: apartment.number })}
        </h1>
      </div>
      <ReadingHistory history={history} />
    </div>
  );
}
