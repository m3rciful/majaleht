import { Skeleton } from "@heroui/react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getDb } from "@/db/client";
import { InviteForm } from "@/components/invitations/invite-form";
import { RevokeButton } from "@/components/invitations/revoke-button";
import { Link } from "@/i18n/navigation";
import { inviteOptions } from "@/lib/invitations";
import { getBuildingAccess, getUserWithPermission } from "@/server/access";
import { getApartment } from "@/server/apartments";
import { INVITATION_DAYS, listPendingInvitations } from "@/server/invitations";
import { ApartmentForm } from "./apartment-form";
import { MemberActions } from "./member-actions";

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
  const db = getDb();
  const apartment = await getApartment(db, id);
  const user =
    apartment &&
    (await getUserWithPermission(apartment.buildingId, "building.manage"));
  if (!apartment || !user) notFound();

  const t = await getTranslations("Building");
  const profile = await getTranslations("Profile");
  const invitations = await getTranslations("Invitations");
  const locale = await getLocale();
  const [access, pending] = await Promise.all([
    getBuildingAccess(db, user, apartment.buildingId),
    listPendingInvitations(db, apartment.buildingId),
  ]);
  // Only this apartment: the form preselects it
  const options = inviteOptions(access, [
    { id: apartment.id, number: apartment.number },
  ]);
  const invited = pending.filter(
    (p) =>
      p.target.kind === "apartment_member" &&
      p.target.apartmentId === apartment.id,
  );
  const owners = apartment.members.filter((m) => m.relation === "owner");
  const noRepresentative =
    owners.length > 0 && !owners.some((m) => m.isVotingRepresentative);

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
        {noRepresentative && (
          <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
            {t("noRepresentative")}
          </p>
        )}
        {apartment.members.length === 0 ? (
          <p className="text-muted">{t("noPeople")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {apartment.members.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-3 rounded-xl border border-border p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">{m.name}</p>
                  <p className="truncate text-sm text-muted">{m.email}</p>
                  <p className="text-sm">
                    {profile(`relations.${m.relation}`)}
                    {m.isVotingRepresentative && ` (${t("representative")})`}
                  </p>
                </div>
                <MemberActions member={m} apartmentNumber={apartment.number} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {options && (
        <section aria-labelledby="invite" className="flex flex-col gap-4">
          <div>
            <h2 id="invite" className="mb-2 text-lg font-semibold">
              {t("invite")}
            </h2>
            <p className="text-muted">
              {t("inviteIntro", { days: INVITATION_DAYS })}
            </p>
          </div>
          <InviteForm
            key={apartment.id}
            locale={locale}
            buildingId={apartment.buildingId}
            options={options}
          />
          {invited.length > 0 && (
            <div>
              <h3 className="mb-2 font-semibold">{invitations("pending")}</h3>
              <ul className="flex flex-col gap-3">
                {invited.map((p) => (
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
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
