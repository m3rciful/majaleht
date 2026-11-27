import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { describeInvitedAs } from "@/lib/email/invitation";
import { findInvitation } from "@/server/invitations";
import { AcceptForm } from "./accept-form";

// The page an invitation e-mail links to. Public (src/proxy.ts): the
// invited person has no account yet.
export default async function InvitePage({
  params,
}: PageProps<"/[locale]/invite/[token]">) {
  const t = await getTranslations("Invite");
  const header = await getTranslations("Header");

  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-10"
    >
      <div>
        <p className="mb-6 text-lg font-semibold">{header("appName")}</p>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
      </div>
      <Suspense>
        <Invitation params={params} />
      </Suspense>
    </main>
  );
}

async function Invitation({
  params,
}: {
  params: PageProps<"/[locale]/invite/[token]">["params"];
}) {
  const { token } = await params;
  const t = await getTranslations("Invite");
  const locale = await getLocale();
  const invitation = await findInvitation(getDb(), token);

  if (!invitation || invitation.state !== "valid") {
    const message = !invitation
      ? t("invalid")
      : invitation.state === "expired"
        ? t("expired")
        : invitation.state === "accepted"
          ? t("used")
          : t("revoked");
    return (
      <div className="flex flex-col gap-4">
        <p role="alert">{message}</p>
        <Link href="/login" className="font-medium underline">
          {t("toLogin")}
        </Link>
      </div>
    );
  }

  const what = describeInvitedAs(
    locale,
    invitation.role
      ? { role: invitation.role }
      : {
          relation: invitation.relation!,
          apartmentNumber: invitation.apartmentNumber!,
        },
  );
  return (
    <>
      <div className="flex flex-col gap-2">
        <p>
          {invitation.inviterName
            ? t("invitedBy", {
                inviter: invitation.inviterName,
                address: invitation.buildingAddress,
                what,
              })
            : t("invitedNoInviter", {
                address: invitation.buildingAddress,
                what,
              })}
        </p>
        <p className="text-sm text-muted">
          {t("forEmail", { email: invitation.email })}
        </p>
      </div>
      <AcceptForm locale={locale} token={token} />
    </>
  );
}
