import { Skeleton } from "@heroui/react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getUserWithPermission } from "@/server/access";
import { getApartment } from "@/server/apartments";
import { ApartmentForm } from "./apartment-form";

// One apartment for the board: details to edit and the people linked to it.
// The apartment's own building decides access, not the current building.
export default function ApartmentPage({
  params,
}: PageProps<"/[locale]/building/apartments/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Apartment params={params} />
    </Suspense>
  );
}

async function Apartment({
  params,
}: {
  params: PageProps<"/[locale]/building/apartments/[id]">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const apartment = await getApartment(getDb(), id);
  if (
    !apartment ||
    !(await getUserWithPermission(apartment.buildingId, "building.manage"))
  )
    notFound();

  const t = await getTranslations("Building");
  const profile = await getTranslations("Profile");
  const locale = await getLocale();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/building" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">
          {t("apartmentTitle", { number: apartment.number })}
        </h1>
        <p className="text-muted">
          {t("location", {
            staircase: apartment.staircaseNumber,
            floor: apartment.floor,
          })}
        </p>
      </div>

      <section aria-labelledby="details">
        <h2 id="details" className="mb-3 text-lg font-semibold">
          {t("details")}
        </h2>
        <ApartmentForm
          key={apartment.id}
          locale={locale}
          apartment={apartment}
        />
      </section>

      <section aria-labelledby="people">
        <h2 id="people" className="mb-2 text-lg font-semibold">
          {t("people")}
        </h2>
        {apartment.members.length === 0 ? (
          <p className="text-muted">{t("noPeople")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {apartment.members.map((m) => (
              <li key={m.email} className="rounded-xl border border-border p-4">
                <p className="font-medium">{m.name}</p>
                <p className="truncate text-sm text-muted">{m.email}</p>
                <p className="text-sm">
                  {profile(`relations.${m.relation}`)}
                  {m.isVotingRepresentative && ` (${t("representative")})`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-8 w-48 rounded-md" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
