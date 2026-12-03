// Mailpit API helpers: read e-mails sent by the app (login links, notifications).
// API docs: https://mailpit.axllent.org/docs/api-v1/

const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://mailpit:8025";

type MessageSummary = { ID: string; Subject: string; Created: string };

/**
 * Returns a unique address for one test. Tests run in parallel and share one
 * Mailpit, so each test must use its own address instead of clearing the box.
 */
export function uniqueEmail(label = "user"): string {
  return `${label}+${crypto.randomUUID()}@test.local`;
}

/** Deletes only the e-mails sent to `to` (safe with parallel tests). */
export async function deleteEmailsTo(to: string): Promise<void> {
  const query = encodeURIComponent(`to:"${to}"`);
  await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`, {
    method: "DELETE",
  });
}

/**
 * Waits for the newest e-mail sent to `to` and returns its text body. Seed
 * addresses get e-mails from tests running at the same time: pass a unique
 * part of the `subject` for those.
 */
export async function waitForEmail(
  to: string,
  {
    timeoutMs = 10_000,
    subject,
  }: { timeoutMs?: number; subject?: string } = {},
): Promise<{ subject: string; text: string; html: string }> {
  const deadline = Date.now() + timeoutMs;
  const query = encodeURIComponent(
    `to:"${to}"${subject ? ` subject:"${subject}"` : ""}`,
  );

  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${query}&limit=1`,
    );
    const { messages } = (await res.json()) as { messages: MessageSummary[] };
    const newest = messages[0];
    if (newest) {
      const msg = await fetch(`${MAILPIT_URL}/api/v1/message/${newest.ID}`);
      const body = (await msg.json()) as {
        Subject: string;
        Text: string;
        HTML: string;
      };
      return { subject: body.Subject, text: body.Text, html: body.HTML };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No e-mail to ${to} within ${timeoutMs} ms`);
}

/** Checks that no e-mail to `to` arrives within `waitMs`. */
export async function expectNoEmail(to: string, waitMs = 3_000) {
  const query = encodeURIComponent(`to:"${to}"`);
  await new Promise((r) => setTimeout(r, waitMs));
  const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`);
  const { messages } = (await res.json()) as { messages: MessageSummary[] };
  if (messages.length > 0) {
    throw new Error(`Expected no e-mail to ${to}, got ${messages.length}`);
  }
}

/** Extracts the first link that starts with `prefix` (e.g. APP_URL) from an e-mail. */
export function extractLink(text: string, prefix: string): string {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = text.match(new RegExp(`${escaped}[^\\s"'<>]+`));
  if (!match) throw new Error(`No link starting with ${prefix} in e-mail`);
  return match[0];
}
