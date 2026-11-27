// Outgoing e-mail over SMTP (SMTP_URL). In development and CI it goes to
// Mailpit (http://localhost:8025); production uses the KÜ's mail provider.
import nodemailer, { type Transporter } from "nodemailer";

export type Mail = { to: string; subject: string; text: string; html: string };

const globalForMail = globalThis as { __kuMailer?: Transporter };

function getTransport(): Transporter {
  const url = process.env.SMTP_URL;
  if (!url) throw new Error("SMTP_URL is not set");
  globalForMail.__kuMailer ??= nodemailer.createTransport(url);
  return globalForMail.__kuMailer;
}

export async function sendMail(mail: Mail): Promise<void> {
  await getTransport().sendMail({
    from: process.env.MAIL_FROM ?? "KÜ portal <noreply@localhost>",
    ...mail,
  });
}
