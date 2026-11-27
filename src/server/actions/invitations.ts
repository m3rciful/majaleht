"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db/client";
import { apartments, buildings } from "@/db/schema";
import { BUILDING_ROLES, MEMBER_RELATIONS } from "@/db/schema/enums";
import type { AppLocale } from "@/i18n/routing";
import { renderInvitationEmail } from "@/lib/email/invitation";
import { invitationPermission } from "@/lib/invitations";
import { requirePermission } from "../access";
import { getAuth } from "../auth";
import {
  acceptInvitation,
  createInvitation,
  findPendingInvitation,
  INVITATION_DAYS,
  InvitationNotValidError,
  revokeInvitation,
} from "../invitations";
import { sendMail } from "../mail";

const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("building_role"), role: z.enum(BUILDING_ROLES) }),
  z.object({
    kind: z.literal("apartment_member"),
    relation: z.enum(MEMBER_RELATIONS),
    apartmentId: z.uuid(),
    makeRepresentative: z.boolean().optional(),
  }),
]);

const sendSchema = z.object({
  buildingId: z.uuid(),
  email: z.email(),
  target: targetSchema,
});

type SendInvitationResult =
  | { status: "sent"; email: string }
  | { status: "already_member" }
  | { status: "invalid" };

/**
 * Invites someone by e-mail. The permission depends on the target (see
 * invitationPermission and docs/data-model.md). Server actions have no root
 * params: the page passes its locale, used for the e-mail.
 */
export async function sendInvitation(
  locale: AppLocale,
  input: unknown,
): Promise<SendInvitationResult> {
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" };
  const { buildingId, email, target } = parsed.data;

  const db = getDb();
  if (target.kind === "apartment_member") {
    // The apartment must belong to this building
    const [apartment] = await db
      .select({ buildingId: apartments.buildingId })
      .from(apartments)
      .where(eq(apartments.id, target.apartmentId));
    if (apartment?.buildingId !== buildingId) return { status: "invalid" };
  }
  const { action, apartmentId } = invitationPermission(target);
  const inviter = await requirePermission(buildingId, action, apartmentId);

  const result = await createInvitation(db, {
    buildingId,
    email,
    target,
    invitedBy: inviter.id,
  });
  if (result.status === "already_member") return result;

  const [building] = await db
    .select({ address: buildings.address })
    .from(buildings)
    .where(eq(buildings.id, buildingId));
  const apartmentNumber =
    target.kind === "apartment_member"
      ? (
          await db
            .select({ number: apartments.number })
            .from(apartments)
            .where(eq(apartments.id, target.apartmentId))
        )[0]?.number
      : undefined;

  const mail = renderInvitationEmail({
    locale,
    url: `${process.env.APP_URL}/${locale}/invite/${result.token}`,
    inviterName: inviter.name,
    address: building!.address,
    invitedAs:
      target.kind === "building_role"
        ? { role: target.role }
        : { relation: target.relation, apartmentNumber: apartmentNumber! },
    days: INVITATION_DAYS,
  });
  await sendMail({ to: email.toLowerCase(), ...mail });
  refresh(); // the list of pending invitations
  return { status: "sent", email: email.toLowerCase() };
}

/** Cancels a pending invitation; allowed to whoever may send it. */
export async function revokeInvitationAction(id: unknown): Promise<void> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return;
  const db = getDb();
  const invitation = await findPendingInvitation(db, parsed.data);
  if (!invitation) return; // already accepted, revoked or expired
  const { action, apartmentId } = invitationPermission(invitation.target);
  await requirePermission(invitation.buildingId, action, apartmentId);
  await revokeInvitation(db, parsed.data);
  refresh();
}

export type AcceptInvitationState =
  | { status: "idle" }
  | { status: "invalidName"; name: string }
  | { status: "notValid" }
  | { status: "accepted"; email: string };

/** Accepts an invitation and e-mails a sign-in link to the new member. */
export async function acceptInvitationAction(
  locale: AppLocale,
  token: string,
  _previous: AcceptInvitationState,
  formData: FormData,
): Promise<AcceptInvitationState> {
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1 || name.length > 100) {
    return { status: "invalidName", name };
  }

  let email: string;
  try {
    ({ email } = await acceptInvitation(getDb(), token, { name, locale }));
  } catch (error) {
    if (error instanceof InvitationNotValidError) return { status: "notValid" };
    throw error;
  }

  await getAuth().api.signInMagicLink({
    body: { email, callbackURL: `/${locale}` },
    headers: await headers(),
  });
  return { status: "accepted", email };
}
