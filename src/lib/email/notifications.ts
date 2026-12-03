// Notification e-mails (announcements, fault reports), in the recipient's
// language. Texts are in messages/*.json ("Email.*"). Every one ends with a
// link to the profile, where the kind can be turned off.
import { createTranslator } from "next-intl";
import en from "../../../messages/en.json";
import et from "../../../messages/et.json";
import ru from "../../../messages/ru.json";
import type { FaultStatus } from "@/db/schema/enums";
import type { AppLocale } from "@/i18n/routing";

const messages = { en, et, ru };

type Rendered = { subject: string; text: string; html: string };

function layout({
  locale,
  intro,
  quote,
  button,
  url,
  footer,
  settingsUrl,
}: {
  locale: AppLocale;
  intro: string[];
  /** Text written by someone (announcement body, a note), shown as is. */
  quote?: string | null;
  button: string;
  url: string;
  footer: string;
  settingsUrl: string;
}): Omit<Rendered, "subject"> {
  const text = [
    ...intro,
    ...(quote ? ["", quote] : []),
    "",
    url,
    "",
    "--",
    footer,
    settingsUrl,
  ].join("\n");
  const html = `<!doctype html>
<html lang="${locale}">
  <body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #1a1a1a">
    ${intro.map((p) => `<p>${escapeHtml(p)}</p>`).join("\n    ")}
    ${
      quote
        ? `<div style="white-space: pre-wrap; border-left: 3px solid #d0d0d0; padding-left: 12px; margin: 16px 0">${escapeHtml(quote)}</div>`
        : ""
    }
    <p>
      <a href="${escapeHtml(url)}"
         style="display: inline-block; padding: 12px 20px; border-radius: 8px; background: #0060df; color: #ffffff; text-decoration: none">
        ${escapeHtml(button)}
      </a>
    </p>
    <p style="color: #555555; font-size: 14px">
      ${escapeHtml(footer)}
      <a href="${escapeHtml(settingsUrl)}" style="color: #555555">${escapeHtml(settingsUrl)}</a>
    </p>
  </body>
</html>`;
  return { text, html };
}

const translator = <N extends "Email" | "Faults">(
  locale: AppLocale,
  namespace: N,
) => createTranslator({ locale, messages: messages[locale], namespace });

/** Link to the profile, where notifications are turned off. */
const settingsUrl = (appUrl: string, locale: AppLocale) =>
  `${appUrl}/${locale}/profile#notifications`;

export function renderAnnouncementEmail({
  locale,
  appUrl,
  id,
  address,
  title,
  body,
  staircaseNumber,
}: {
  locale: AppLocale;
  appUrl: string;
  id: string;
  address: string;
  title: string;
  body: string;
  staircaseNumber: number | null;
}): Rendered {
  const t = translator(locale, "Email");
  const where =
    staircaseNumber === null
      ? t("announcement.wholeBuilding", { address })
      : t("announcement.staircase", { address, number: staircaseNumber });
  return {
    subject: t("announcement.subject", { title }),
    ...layout({
      locale,
      intro: [t("announcement.intro", { where }), title],
      quote: body,
      button: t("announcement.button"),
      url: `${appUrl}/${locale}/announcements/${id}`,
      footer: t("footer.announcement"),
      settingsUrl: settingsUrl(appUrl, locale),
    }),
  };
}

export function renderNewFaultEmail({
  locale,
  appUrl,
  id,
  address,
  title,
  description,
  reporterName,
  apartmentNumber,
}: {
  locale: AppLocale;
  appUrl: string;
  id: string;
  address: string;
  title: string;
  description: string;
  reporterName: string;
  apartmentNumber: string | null;
}): Rendered {
  const t = translator(locale, "Email");
  const place =
    apartmentNumber === null
      ? t("faultNew.commonAreas")
      : t("faultNew.apartment", { number: apartmentNumber });
  return {
    subject: t("faultNew.subject", { title }),
    ...layout({
      locale,
      intro: [
        t("faultNew.intro", { reporter: reporterName, address, place }),
        title,
      ],
      quote: description,
      button: t("faultNew.button"),
      url: `${appUrl}/${locale}/faults/${id}`,
      footer: t("footer.faultNew"),
      settingsUrl: settingsUrl(appUrl, locale),
    }),
  };
}

export function renderFaultStatusEmail({
  locale,
  appUrl,
  id,
  title,
  status,
  changed,
  note,
}: {
  locale: AppLocale;
  appUrl: string;
  id: string;
  title: string;
  status: FaultStatus;
  /** false: only a note was added. */
  changed: boolean;
  note: string | null;
}): Rendered {
  const t = translator(locale, "Email");
  const statusName = translator(locale, "Faults")(`status.${status}`);
  return {
    subject: changed
      ? t("faultStatus.subject", { title, status: statusName })
      : t("faultStatus.subjectNote", { title }),
    ...layout({
      locale,
      intro: [
        changed
          ? t("faultStatus.intro", { title, status: statusName })
          : t("faultStatus.introNote", { title }),
      ],
      quote: note,
      button: t("faultStatus.button"),
      url: `${appUrl}/${locale}/faults/${id}`,
      footer: t("footer.faultStatus"),
      settingsUrl: settingsUrl(appUrl, locale),
    }),
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
