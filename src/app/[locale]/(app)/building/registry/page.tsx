import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getUserWithPermission } from "@/server/access";
import { getBuildingCredential } from "@/server/building-credentials";
import { getCurrentContext } from "@/server/current-building";
import { getStoredKu } from "@/server/ku-registry";
import { KuRefresh } from "./ku-refresh";
import { RikAccountForm, StoredRikAccount } from "./rik-account-form";

// The KÜ's Äriregister XML API account, for the board. The password is never
// sent to the browser; the actions check the permission again.
export default function RegistryAccountPage() {
  const t = useTranslations("RikAccount");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/building" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <Account />
      </Suspense>
    </div>
  );
}

async function Account() {
  const t = await getTranslations("RikAccount");
  const { current } = await getCurrentContext();
  if (!current || !(await getUserWithPermission(current.id, "building.manage")))
    notFound();
  const db = getDb();
  const [stored, ku] = await Promise.all([
    getBuildingCredential(db, current.id, "rik"),
    getStoredKu(db, current.id),
  ]);

  return (
    <>
      <p className="text-muted">{t("intro", { ku: current.kuName })}</p>
      {stored ? (
        <StoredRikAccount
          buildingId={current.id}
          login={stored.login}
          readable={stored.secret !== null}
          saved={
            stored.updatedByName
              ? t("savedBy", {
                  date: stored.updatedAt,
                  name: stored.updatedByName,
                })
              : t("savedAt", {
                  date: stored.updatedAt,
                })
          }
        />
      ) : (
        <p className="rounded-xl border border-border px-4 py-3">{t("none")}</p>
      )}
      {stored && ku && (
        <KuRefresh key={current.id} buildingId={current.id} ku={ku} />
      )}
      <RikAccountForm
        key={current.id}
        buildingId={current.id}
        replacing={!!stored}
        login={stored?.login ?? ""}
      />
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}
