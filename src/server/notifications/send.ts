// Sends notification e-mails after an event. Called from server actions in
// `after()`: the person who acted does not wait for SMTP, and a failed
// e-mail is logged, never shown to them.
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  announcements,
  apartments,
  buildings,
  faultReports,
  staircases,
  users,
} from "@/db/schema";
import type { FaultStatus } from "@/db/schema/enums";
import {
  renderAnnouncementEmail,
  renderFaultStatusEmail,
  renderNewFaultEmail,
} from "@/lib/email/notifications";
import { sendMail } from "../mail";
import {
  announcementRecipients,
  boardRecipients,
  faultReporterRecipient,
  type Recipient,
} from "./recipients";

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/**
 * All at once: the mail pool (src/server/mail.ts) queues them. A failure
 * leaves out that person only.
 */
async function sendEach(
  what: string,
  recipients: Recipient[],
  render: (r: Recipient) => { subject: string; text: string; html: string },
) {
  const results = await Promise.allSettled(
    recipients.map((r) => sendMail({ to: r.email, ...render(r) })),
  );
  results.forEach((result, i) => {
    if (result.status === "rejected") {
      console.error(
        `Notification (${what}) to user ${recipients[i]?.id} failed:`,
        result.reason,
      );
    }
  });
  const failed = results.filter((r) => r.status === "rejected").length;
  console.info(
    `Notification (${what}): ${recipients.length - failed} of ${recipients.length} sent`,
  );
}

export async function notifyAnnouncement(id: string): Promise<void> {
  const db = getDb();
  const [a] = await db
    .select({
      title: announcements.title,
      body: announcements.body,
      buildingId: announcements.buildingId,
      staircaseId: announcements.staircaseId,
      staircaseNumber: staircases.number,
      authorId: announcements.authorId,
      address: buildings.address,
    })
    .from(announcements)
    .innerJoin(buildings, eq(buildings.id, announcements.buildingId))
    .leftJoin(staircases, eq(staircases.id, announcements.staircaseId))
    .where(eq(announcements.id, id));
  if (!a) return;
  const recipients = await announcementRecipients(
    db,
    a.buildingId,
    a.staircaseId,
    a.authorId ?? "",
  );
  await sendEach("announcement", recipients, (r) =>
    renderAnnouncementEmail({
      locale: r.locale,
      appUrl: appUrl(),
      id,
      address: a.address,
      title: a.title,
      body: a.body,
      staircaseNumber: a.staircaseNumber,
    }),
  );
}

export async function notifyNewFault(id: string): Promise<void> {
  const db = getDb();
  const [f] = await db
    .select({
      title: faultReports.title,
      description: faultReports.description,
      buildingId: faultReports.buildingId,
      reporterId: faultReports.reporterId,
      reporterName: users.name,
      apartmentNumber: apartments.number,
      address: buildings.address,
    })
    .from(faultReports)
    .innerJoin(buildings, eq(buildings.id, faultReports.buildingId))
    .leftJoin(users, eq(users.id, faultReports.reporterId))
    .leftJoin(apartments, eq(apartments.id, faultReports.apartmentId))
    .where(eq(faultReports.id, id));
  if (!f) return;
  const recipients = await boardRecipients(
    db,
    f.buildingId,
    f.reporterId ?? "",
  );
  await sendEach("new fault report", recipients, (r) =>
    renderNewFaultEmail({
      locale: r.locale,
      appUrl: appUrl(),
      id,
      address: f.address,
      title: f.title,
      description: f.description,
      reporterName: f.reporterName ?? "",
      apartmentNumber: f.apartmentNumber,
    }),
  );
}

export async function notifyFaultStatus(
  id: string,
  actorId: string,
  change: { status: FaultStatus; changed: boolean; note: string | null },
): Promise<void> {
  const db = getDb();
  const [f] = await db
    .select({ title: faultReports.title, reporterId: faultReports.reporterId })
    .from(faultReports)
    .where(eq(faultReports.id, id));
  if (!f) return;
  const recipient = await faultReporterRecipient(db, f.reporterId, actorId);
  await sendEach("fault status", recipient ? [recipient] : [], (r) =>
    renderFaultStatusEmail({
      locale: r.locale,
      appUrl: appUrl(),
      id,
      title: f.title,
      ...change,
    }),
  );
}
