import { Skeleton } from "@heroui/react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { describeInvitedAs } from "@/lib/email/invitation";
import { canInvite } from "@/lib/invitations";
import { getCurrentContext } from "@/server/current-building";
import { getInviteOptions } from "@/server/invite-options";
import { INVITATION_DAYS, listPendingInvitations } from "@/server/invitations";
import { InviteForm } from "@/components/invitations/invite-form";
import { RevokeButton } from "@/components/invitations/revoke-button";

// Invite people to the current building and see who has not accepted yet.
// The form offers only what the user may invite; the actions check again.
export default function InvitationsPage() {
  const t = useTranslations("Invitations");
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Invitations />
      </Suspense>
    </div>
  );
}

async function Invitations() {
  const t = await getTranslations("Invitations");
  const locale = await getLocale();
  const format = await getFormatter();
  const { user, current } = await getCurrentContext();
  if (!user || !current) return <p className="text-muted">{t("noBuilding")}</p>;

  const db = getDb();
  const [{ access, options }, pending] = await Promise.all([
    getInviteOptions(db, user, current.id),
    listPendingInvitations(db, current.id),
  ]);
  if (!options) return <p className="text-muted">{t("notAllowed")}</p>;
  const visible = pending.filter((p) => canInvite(access, p.target));

  return (
    <>
      <section className="flex flex-col gap-4">
        <p className="text-muted">
          {t("intro", { address: current.address, days: INVITATION_DAYS })}
        </p>
        <InviteForm
          key={current.id}
          locale={locale}
          buildingId={current.id}
          options={options}
        />
      </section>

      <section aria-labelledby="pending">
        <h2 id="pending" className="mb-2 text-lg font-semibold">
          {t("pending")}
        </h2>
        {visible.length === 0 ? (
          <p className="text-muted">{t("noPending")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {visible.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-4 rounded-xl border border-border p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.email}</p>
                  <p className="text-sm">
                    {describeInvitedAs(
                      locale,
                      p.target.kind === "building_role"
                        ? { role: p.target.role }
                        : {
                            relation: p.target.relation,
                            apartmentNumber: p.apartmentNumber!,
                          },
                    )}
                  </p>
                  <p className="text-sm text-muted">
                    {t("validUntil", {
                      date: format.dateTime(p.expiresAt, {
                        dateStyle: "medium",
                      }),
                    })}
                  </p>
                </div>
                <RevokeButton id={p.id} email={p.email} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-4 w-64 rounded-md" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </div>
  );
}
