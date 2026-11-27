// The invitation e-mail, in the inviter's UI language. Texts are in
// messages/*.json ("Email.invitation"); role names come from "Profile".
import { createTranslator } from "next-intl";
import en from "../../../messages/en.json";
import et from "../../../messages/et.json";
import ru from "../../../messages/ru.json";
import type { BuildingRole, MemberRelation } from "@/db/schema/enums";
import type { AppLocale } from "@/i18n/routing";

const messages = { en, et, ru };

export type InvitedAs =
  | { role: BuildingRole }
  | { relation: MemberRelation; apartmentNumber: string };

/** "Chairman of the board" / "Owner, Apartment 12" in the given language. */
export function describeInvitedAs(locale: AppLocale, as: InvitedAs): string {
  const t = createTranslator({
    locale,
    messages: messages[locale],
    namespace: "Profile",
  });
  return "role" in as
    ? t(`roles.${as.role}`)
    : `${t(`relations.${as.relation}`)}, ${t("apartment", { number: as.apartmentNumber })}`;
}

export function renderInvitationEmail({
  locale,
  url,
  inviterName,
  address,
  invitedAs,
  days,
}: {
  locale: AppLocale;
  url: string;
  inviterName: string;
  address: string;
  invitedAs: InvitedAs;
  days: number;
}) {
  const t = createTranslator({
    locale,
    messages: messages[locale],
    namespace: "Email.invitation",
  });
  const what = describeInvitedAs(locale, invitedAs);
  const subject = t("subject", { address });
  const intro = t("intro", { inviter: inviterName, address, what });
  const button = t("button");
  const expires = t("expires", { days });
  const ignore = t("ignore");

  const text = [intro, "", url, "", expires, ignore].join("\n");
  const html = `<!doctype html>
<html lang="${locale}">
  <body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #1a1a1a">
    <p>${escapeHtml(intro)}</p>
    <p>
      <a href="${escapeHtml(url)}"
         style="display: inline-block; padding: 12px 20px; border-radius: 8px; background: #0060df; color: #ffffff; text-decoration: none">
        ${escapeHtml(button)}
      </a>
    </p>
    <p style="color: #555555">${escapeHtml(expires)}<br>${escapeHtml(ignore)}</p>
  </body>
</html>`;
  return { subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
