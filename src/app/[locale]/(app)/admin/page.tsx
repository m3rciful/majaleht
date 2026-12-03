import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { buildInfo, LICENSE, SOURCE_URL } from "@/lib/about";
import { getCurrentContext } from "@/server/current-building";

// Settings of the whole installation, for system admins only: for anyone
// else the page does not exist.
export default function SystemPage() {
  const t = useTranslations("System");
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<SystemSkeleton />}>
        <AdminOnly />
      </Suspense>
    </div>
  );
}

async function AdminOnly() {
  const t = await getTranslations("System");
  const { user, buildings } = await getCurrentContext();
  if (!user?.isSystemAdmin) notFound();
  const { version, commit } = buildInfo();

  return (
    <>
      <p className="text-muted">{t("intro")}</p>

      <section aria-labelledby="system-buildings">
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2 id="system-buildings" className="text-lg font-semibold">
            {t("buildings")}
          </h2>
          <Link
            href="/admin/buildings/new"
            className="text-sm font-medium underline"
          >
            {t("addBuilding")}
          </Link>
        </div>
        {buildings.length === 0 ? (
          <p className="text-muted">{t("noBuildings")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {buildings.map((b) => (
              <li key={b.id} className="px-4 py-3">
                <p className="font-medium">{b.address}</p>
                <p className="text-sm text-muted">{b.kuName}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="system-backup" className="flex flex-col gap-2">
        <h2 id="system-backup" className="text-lg font-semibold">
          {t("backup")}
        </h2>
        <p>{t("backupIntro")}</p>
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
          {t("backupPersonalData")}
        </p>
        <p>
          {/* A route handler, not a page: a plain link downloads the file */}
          <a
            href="/api/admin/backup"
            download
            className="font-medium underline"
          >
            {t("backupDownload")}
          </a>
        </p>
      </section>

      <section aria-labelledby="system-about">
        <h2 id="system-about" className="mb-2 text-lg font-semibold">
          {t("about")}
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">{t("version")}</dt>
          <dd>
            {commit ? t("versionWithCommit", { version, commit }) : version}
          </dd>
          <dt className="text-muted">{t("license")}</dt>
          <dd>{LICENSE}</dd>
          <dt className="text-muted">{t("source")}</dt>
          <dd className="min-w-0 break-words">
            <a href={SOURCE_URL} className="font-medium underline">
              {SOURCE_URL.replace(/^https:\/\//, "")}
            </a>
          </dd>
        </dl>
      </section>
    </>
  );
}

function SystemSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
