// Outgoing e-mail over SMTP (SMTP_URL). In development and CI it goes to
// Mailpit (http://localhost:8025); production uses the KÜ's mail provider.
import nodemailer, { type Transporter } from "nodemailer";

export type Mail = { to: string; subject: string; text: string; html: string };

const globalForMail = globalThis as { __kuMailer?: Transporter };

function getTransport(): Transporter {
  const url = process.env.SMTP_URL;
  if (!url) throw new Error("SMTP_URL is not set");
  // Pooled: notifications send many e-mails at once over a few reused
  // connections (5 at most) instead of one connection per e-mail
  globalForMail.__kuMailer ??= nodemailer.createTransport({ url, pool: true });
  return globalForMail.__kuMailer;
}

export async function sendMail(mail: Mail): Promise<void> {
  await getTransport().sendMail({
    from: process.env.MAIL_FROM ?? "Majaleht <noreply@localhost>",
    ...mail,
  });
}
