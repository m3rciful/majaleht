import { Chip, Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getUserWithPermission } from "@/server/access";
import { listBuildingApartments } from "@/server/apartments";
import { getCurrentContext } from "@/server/current-building";

// Apartments of the current building by staircase, for the board. Anyone
// else gets a 404; the edit action checks again.
export default function BuildingPage() {
  const t = useTranslations("Building");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Apartments />
      </Suspense>
    </div>
  );
}

async function Apartments() {
  const t = await getTranslations("Building");
  const format = await getFormatter();
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "building.manage")))
    notFound();

  const stairs = await listBuildingApartments(getDb(), current.id);
  const all = stairs.flatMap((s) => s.apartments);
  const missing = all.filter(
    (a) => a.areaM2 === null || a.shareNumerator === null,
  ).length;

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="text-muted">
          {t("intro", {
            address: current.address,
            staircases: stairs.length,
            apartments: all.length,
          })}
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/building/board" className="font-medium underline">
            {t("boardLink")}
          </Link>
          <Link href="/building/import" className="font-medium underline">
            {t("importLink")}
          </Link>
          <Link href="/building/rules" className="font-medium underline">
            {t("rulesLink")}
          </Link>
          <Link href="/building/registry" className="font-medium underline">
            {t("registryLink")}
          </Link>
        </p>
        {missing > 0 && (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
            {t("missing", { count: missing })}
          </p>
        )}
      </div>

      {stairs.map((s) => (
        <section key={s.id} aria-labelledby={`staircase-${s.number}`}>
          <h2
            id={`staircase-${s.number}`}
            className="mb-2 text-lg font-semibold"
          >
            {t("staircase", { number: s.number })}
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {s.apartments.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/building/apartments/${a.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {t("apartmentTitle", { number: a.number })}
                    </span>
                    <span className="block text-sm text-muted">
                      {[
                        t("floor", { floor: a.floor }),
                        a.rooms !== null && t("rooms", { count: a.rooms }),
                        a.areaM2 !== null
                          ? t("area", {
                              area: format.number(a.areaM2, {
                                maximumFractionDigits: 2,
                              }),
                            })
                          : t("noArea"),
                        t("owners", { count: a.owners }),
                        t("residents", { count: a.residents }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {a.status === "vacant" && (
                    <Chip size="sm">{t("vacant")}</Chip>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
