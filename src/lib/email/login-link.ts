// The e-mail with a sign-in link, in the user's language. Plain text and a
// simple HTML version; texts are in messages/*.json ("Email.loginLink").
import { createTranslator } from "next-intl";
import en from "../../../messages/en.json";
import et from "../../../messages/et.json";
import ru from "../../../messages/ru.json";
import type { AppLocale } from "@/i18n/routing";

const messages = { en, et, ru };

export function renderLoginLinkEmail({
  locale,
  url,
  minutes,
}: {
  locale: AppLocale;
  url: string;
  minutes: number;
}) {
  const t = createTranslator({
    locale,
    messages: messages[locale],
    namespace: "Email.loginLink",
  });

  const subject = t("subject");
  const intro = t("intro");
  const button = t("button");
  const expires = t("expires", { minutes });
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
