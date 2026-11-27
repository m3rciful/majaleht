// Invitations (docs/data-model.md): create, look up by token, accept.
// No session or permission checks here: the server actions do that
// (src/server/actions/invitations.ts) with `invitationPermission`
// (src/lib/invitations.ts).
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartmentMembers,
  apartments,
  buildingRoles,
  buildings,
  invitations,
  users,
  type BuildingRole,
  type Locale,
  type MemberRelation,
} from "@/db/schema";
import type { InvitationTarget } from "@/lib/invitations";

export const INVITATION_DAYS = 14;

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type CreateInvitationResult =
  | { status: "created"; token: string; invitationId: string }
  | { status: "already_member" };

/**
 * Creates an invitation and returns the token for the e-mail link (shown
 * only once). A newer invitation replaces a pending one for the same person
 * and place. Nothing is created if the person already has that role.
 */
export async function createInvitation(
  db: DbOrTx,
  input: {
    buildingId: string;
    email: string;
    target: InvitationTarget;
    invitedBy: string;
  },
): Promise<CreateInvitationResult> {
  const email = normalizeEmail(input.email);
  const { target } = input;

  return db.transaction(async (tx) => {
    if (await hasTarget(tx, input.buildingId, email, target)) {
      return { status: "already_member" } as const;
    }

    const samePlace =
      target.kind === "building_role"
        ? eq(invitations.role, target.role)
        : and(
            eq(invitations.apartmentId, target.apartmentId),
            eq(invitations.relation, target.relation),
          );
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(invitations.buildingId, input.buildingId),
          eq(invitations.email, email),
          eq(invitations.kind, target.kind),
          samePlace,
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      );

    const token = randomBytes(32).toString("base64url");
    const [row] = await tx
      .insert(invitations)
      .values({
        buildingId: input.buildingId,
        email,
        kind: target.kind,
        role: target.kind === "building_role" ? target.role : null,
        relation: target.kind === "apartment_member" ? target.relation : null,
        apartmentId:
          target.kind === "apartment_member" ? target.apartmentId : null,
        makeRepresentative:
          target.kind === "apartment_member" &&
          target.relation === "owner" &&
          !!target.makeRepresentative,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 3600 * 1000),
        invitedBy: input.invitedBy,
      })
      .returning({ id: invitations.id });
    return { status: "created", token, invitationId: row!.id } as const;
  });
}

/** Does the person already have this role / membership? */
async function hasTarget(
  db: DbOrTx,
  buildingId: string,
  email: string,
  target: InvitationTarget,
): Promise<boolean> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  if (!user) return false;

  if (target.kind === "building_role") {
    const [role] = await db
      .select({ id: buildingRoles.id })
      .from(buildingRoles)
      .where(
        and(
          eq(buildingRoles.buildingId, buildingId),
          eq(buildingRoles.userId, user.id),
          eq(buildingRoles.role, target.role),
        ),
      );
    return !!role;
  }
  const [member] = await db
    .select({ id: apartmentMembers.id })
    .from(apartmentMembers)
    .where(
      and(
        eq(apartmentMembers.apartmentId, target.apartmentId),
        eq(apartmentMembers.userId, user.id),
        isNull(apartmentMembers.validTo),
      ),
    );
  return !!member;
}

export type InvitationView = {
  id: string;
  email: string;
  state: "valid" | "expired" | "accepted" | "revoked";
  buildingAddress: string;
  kind: "building_role" | "apartment_member";
  role: BuildingRole | null;
  relation: MemberRelation | null;
  apartmentNumber: string | null;
  inviterName: string | null;
};

/** What the invitation page shows; `null` for an unknown token. */
export async function findInvitation(
  db: DbOrTx,
  token: string,
): Promise<InvitationView | null> {
  const [row] = await db
    .select({
      id: invitations.id,
      email: invitations.email,
      kind: invitations.kind,
      role: invitations.role,
      relation: invitations.relation,
      expiresAt: invitations.expiresAt,
      acceptedAt: invitations.acceptedAt,
      revokedAt: invitations.revokedAt,
      buildingAddress: buildings.address,
      apartmentNumber: apartments.number,
      inviterName: users.name,
    })
    .from(invitations)
    .innerJoin(buildings, eq(buildings.id, invitations.buildingId))
    .leftJoin(apartments, eq(apartments.id, invitations.apartmentId))
    .leftJoin(users, eq(users.id, invitations.invitedBy))
    .where(eq(invitations.tokenHash, hashToken(token)));
  if (!row) return null;

  const { expiresAt, acceptedAt, revokedAt, ...rest } = row;
  const state = acceptedAt
    ? "accepted"
    : revokedAt
      ? "revoked"
      : expiresAt <= new Date()
        ? "expired"
        : "valid";
  return { ...rest, state };
}

export class InvitationNotValidError extends Error {
  constructor() {
    super("Invitation is not valid");
  }
}

/**
 * Accepts a valid invitation: creates (or reactivates) the user and adds the
 * role or membership. A new chairman replaces the old one. The first owner
 * of an apartment, or one invited as representative, becomes the voting
 * representative. Returns the user's e-mail for the sign-in link.
 */
export async function acceptInvitation(
  db: DbOrTx,
  token: string,
  input: { name: string; locale: Locale },
): Promise<{ email: string; userId: string }> {
  return db.transaction(async (tx) => {
    // Lock the row: a token is used once even with parallel requests
    const [invitation] = await tx
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.tokenHash, hashToken(token)),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, sql`now()`),
        ),
      )
      .for("update");
    if (!invitation) throw new InvitationNotValidError();

    const [user] = await tx
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        email: invitation.email,
        name: input.name.trim(),
        locale: input.locale,
        emailVerified: true,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: { isActive: true, emailVerified: true },
      })
      .returning({ id: users.id });
    const userId = user!.id;

    if (invitation.kind === "building_role") {
      if (invitation.role === "chairman") {
        await tx
          .delete(buildingRoles)
          .where(
            and(
              eq(buildingRoles.buildingId, invitation.buildingId),
              eq(buildingRoles.role, "chairman"),
            ),
          );
      }
      await tx
        .insert(buildingRoles)
        .values({
          buildingId: invitation.buildingId,
          userId,
          role: invitation.role!,
          assignedBy: invitation.invitedBy,
        })
        .onConflictDoNothing();
    } else {
      const apartmentId = invitation.apartmentId!;
      const active = and(
        eq(apartmentMembers.apartmentId, apartmentId),
        isNull(apartmentMembers.validTo),
      );
      let representative = false;
      if (invitation.relation === "owner") {
        const [current] = await tx
          .select({ id: apartmentMembers.id })
          .from(apartmentMembers)
          .where(
            and(active, eq(apartmentMembers.isVotingRepresentative, true)),
          );
        representative = invitation.makeRepresentative || !current;
        if (representative && current) {
          await tx
            .update(apartmentMembers)
            .set({ isVotingRepresentative: false })
            .where(eq(apartmentMembers.id, current.id));
        }
      }
      await tx
        .insert(apartmentMembers)
        .values({
          apartmentId,
          userId,
          relation: invitation.relation!,
          isVotingRepresentative: representative,
          addedBy: invitation.invitedBy,
        })
        .onConflictDoNothing();
    }

    await tx
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(eq(invitations.id, invitation.id));
    return { email: invitation.email, userId };
  });
}

const pending = and(
  isNull(invitations.acceptedAt),
  isNull(invitations.revokedAt),
  gt(invitations.expiresAt, sql`now()`),
);

export type PendingInvitation = {
  id: string;
  email: string;
  target: InvitationTarget;
  apartmentNumber: string | null;
  expiresAt: Date;
};

function toTarget(row: {
  kind: "building_role" | "apartment_member";
  role: BuildingRole | null;
  relation: MemberRelation | null;
  apartmentId: string | null;
}): InvitationTarget {
  return row.kind === "building_role"
    ? { kind: "building_role", role: row.role! }
    : {
        kind: "apartment_member",
        relation: row.relation!,
        apartmentId: row.apartmentId!,
      };
}

/** Invitations of a building that can still be accepted, newest first. */
export async function listPendingInvitations(
  db: DbOrTx,
  buildingId: string,
): Promise<PendingInvitation[]> {
  const rows = await db
    .select({
      id: invitations.id,
      email: invitations.email,
      kind: invitations.kind,
      role: invitations.role,
      relation: invitations.relation,
      apartmentId: invitations.apartmentId,
      apartmentNumber: apartments.number,
      expiresAt: invitations.expiresAt,
    })
    .from(invitations)
    .leftJoin(apartments, eq(apartments.id, invitations.apartmentId))
    .where(and(eq(invitations.buildingId, buildingId), pending))
    .orderBy(desc(invitations.createdAt));
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    target: toTarget(r),
    apartmentNumber: r.apartmentNumber,
    expiresAt: r.expiresAt,
  }));
}

/** A pending invitation's building and target (to check who may revoke it). */
export async function findPendingInvitation(
  db: DbOrTx,
  id: string,
): Promise<{ buildingId: string; target: InvitationTarget } | null> {
  const [row] = await db
    .select({
      buildingId: invitations.buildingId,
      kind: invitations.kind,
      role: invitations.role,
      relation: invitations.relation,
      apartmentId: invitations.apartmentId,
    })
    .from(invitations)
    .where(and(eq(invitations.id, id), pending));
  return row ? { buildingId: row.buildingId, target: toTarget(row) } : null;
}

/** Cancels a pending invitation: its link stops working. */
export async function revokeInvitation(db: DbOrTx, id: string) {
  await db
    .update(invitations)
    .set({ revokedAt: new Date() })
    .where(and(eq(invitations.id, id), pending));
}
