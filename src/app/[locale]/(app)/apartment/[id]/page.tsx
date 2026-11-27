import { Skeleton } from "@heroui/react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getDb } from "@/db/client";
import { InviteForm } from "@/components/invitations/invite-form";
import { RevokeButton } from "@/components/invitations/revoke-button";
import { Link } from "@/i18n/navigation";
import { canInvite, inviteOptions } from "@/lib/invitations";
import { canManageMember } from "@/lib/members";
import { can, grantablePermissions, permissionKey } from "@/lib/permissions";
import { getBuildingAccess } from "@/server/access";
import { getApartment } from "@/server/apartments";
import { INVITATION_DAYS, listPendingInvitations } from "@/server/invitations";
import { getCurrentUser } from "@/server/session";
import { MemberPermissionsForm } from "./member-permissions-form";
import { RemoveResidentButton } from "./remove-resident-button";

// An apartment for its people (phase 1, step 8): who lives there, and for
// those who manage it (owners, residents with members.invite, the board)
// residents' permissions, removal and invitations. Others get a 404.
export default function ApartmentPage({
  params,
}: PageProps<"/[locale]/apartment/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Apartment params={params} />
    </Suspense>
  );
}

async function Apartment({
  params,
}: {
  params: PageProps<"/[locale]/apartment/[id]">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [user, apartment] = await Promise.all([
    getCurrentUser(),
    getApartment(db, id),
  ]);
  if (!user || !apartment) notFound();
  const access = await getBuildingAccess(db, user, apartment.buildingId);
  const isMember = access.memberships.some((m) => m.apartmentId === id);
  const isBoard = can(access, "building.manage");
  if (!isMember && !isBoard) notFound();

  const t = await getTranslations("Apartment");
  const building = await getTranslations("Building");
  const profile = await getTranslations("Profile");
  const permissionName = await getTranslations("Permissions");
  const invitations = await getTranslations("Invitations");
  const locale = await getLocale();

  const manages = can(access, "members.invite", id);
  const grantable = grantablePermissions(access, id);
  const options = inviteOptions(access, [
    { id: apartment.id, number: apartment.number },
  ]);
  const pending = manages
    ? (await listPendingInvitations(db, apartment.buildingId)).filter(
        (p) =>
          p.target.kind === "apartment_member" &&
          p.target.apartmentId === id &&
          canInvite(access, p.target),
      )
    : [];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold">
          {t("title", { number: apartment.number })}
        </h1>
        <p className="text-muted">
          {building("location", {
            staircase: apartment.staircaseNumber,
            floor: apartment.floor,
          })}
        </p>
        {isBoard && (
          <Link
            href={`/building/apartments/${id}`}
            className="mt-2 inline-block text-sm font-medium underline"
          >
            {t("edit")}
          </Link>
        )}
      </div>

      <section aria-labelledby="people">
        <h2 id="people" className="mb-2 text-lg font-semibold">
          {building("people")}
        </h2>
        <ul className="flex flex-col gap-3">
          {apartment.members.map((m) => {
            const manageable = canManageMember(access, user.id, id, m);
            return (
              <li
                key={m.id}
                className="flex flex-col gap-3 rounded-xl border border-border p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {m.name}
                    {m.userId === user.id && ` (${t("you")})`}
                  </p>
                  {/* E-mails only for those who manage the apartment */}
                  {manages && (
                    <p className="truncate text-sm text-muted">{m.email}</p>
                  )}
                  <p className="text-sm">
                    {profile(`relations.${m.relation}`)}
                    {m.isVotingRepresentative &&
                      ` (${building("representative")})`}
                  </p>
                  {manages && !manageable && m.permissions.length > 0 && (
                    <p className="text-sm text-muted">
                      {t("alsoMay", {
                        list: m.permissions
                          .map((p) => permissionName(permissionKey(p)))
                          .join(", "),
                      })}
                    </p>
                  )}
                </div>
                {manageable && (
                  <>
                    <MemberPermissionsForm
                      member={{
                        id: m.id,
                        name: m.name,
                        permissions: m.permissions,
                      }}
                      defaults={access.residentDefaults}
                      grantable={grantable}
                    />
                    <div>
                      <RemoveResidentButton
                        id={m.id}
                        name={m.name}
                        apartmentNumber={apartment.number}
                      />
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {options && (
        <section aria-labelledby="invite" className="flex flex-col gap-4">
          <div>
            <h2 id="invite" className="mb-2 text-lg font-semibold">
              {t("invite")}
            </h2>
            <p className="text-muted">
              {building("inviteIntro", { days: INVITATION_DAYS })}
            </p>
          </div>
          <InviteForm
            key={apartment.id}
            locale={locale}
            buildingId={apartment.buildingId}
            options={options}
          />
          {pending.length > 0 && (
            <div>
              <h3 className="mb-2 font-semibold">{invitations("pending")}</h3>
              <ul className="flex flex-col gap-3">
                {pending.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.email}</p>
                      <p className="text-sm">
                        {p.target.kind === "apartment_member" &&
                          profile(`relations.${p.target.relation}`)}
                      </p>
                    </div>
                    <RevokeButton id={p.id} email={p.email} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      <Skeleton className="h-8 w-48 rounded-md" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
