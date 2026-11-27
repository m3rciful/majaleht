import { Skeleton } from "@heroui/react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { canRemoveRole } from "@/lib/invitations";
import { can } from "@/lib/permissions";
import { getBuildingAccess } from "@/server/access";
import { listBuildingRoles } from "@/server/board";
import { getCurrentContext } from "@/server/current-building";
import { RemoveRoleButton } from "./remove-role-button";

// The chairman, board members and the accountant of the current building.
// The board sees the list; who may remove whom follows canRemoveRole.
export default function BoardPage() {
  const t = useTranslations("Board");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/building" className="text-sm font-medium underline">
          {t("back")}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Board />
      </Suspense>
    </div>
  );
}

async function Board() {
  const t = await getTranslations("Board");
  const profile = await getTranslations("Profile");
  const { user, current } = await getCurrentContext();
  if (!user || !current) notFound();
  const db = getDb();
  const access = await getBuildingAccess(db, user, current.id);
  if (!can(access, "building.manage") && !can(access, "board.manage"))
    notFound();

  const roles = await listBuildingRoles(db, current.id);
  return (
    <>
      <p className="text-muted">{t("intro", { address: current.address })}</p>
      {roles.length === 0 ? (
        <p className="text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {roles.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-border p-4"
            >
              <div className="min-w-0">
                <p className="font-medium">{r.name}</p>
                <p className="truncate text-sm text-muted">{r.email}</p>
                <p className="text-sm">{profile(`roles.${r.role}`)}</p>
              </div>
              {canRemoveRole(access, r.role) && (
                <RemoveRoleButton id={r.id} name={r.name} role={r.role} />
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">
        {t("hint")}{" "}
        <Link href="/invitations" className="font-medium underline">
          {t("invite")}
        </Link>
      </p>
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
