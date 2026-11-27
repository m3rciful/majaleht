import { and, eq, isNull } from "drizzle-orm";
import { describe, expect } from "vitest";
import {
  apartmentMembers,
  buildingRoles,
  invitations,
  users,
} from "@/db/schema";
import { dbTest as test } from "@/test/db";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import {
  acceptInvitation,
  createInvitation,
  findInvitation,
  findPendingInvitation,
  InvitationNotValidError,
  listPendingInvitations,
  revokeInvitation,
} from "./invitations";

describe("invitations", () => {
  test("invite a new resident: created, shown, accepted once", async ({
    tx,
  }) => {
    const { buildingId, apartments } = await createBuilding(tx);
    const owner = await createUser(tx, { name: "Mari Tamm" });
    const result = await createInvitation(tx, {
      buildingId,
      email: " Uus.Elanik@Example.TEST ",
      target: {
        kind: "apartment_member",
        relation: "resident",
        apartmentId: apartments[0]!.id,
      },
      invitedBy: owner.id,
    });
    expect(result.status).toBe("created");
    const token = result.status === "created" ? result.token : "";

    // Only the hash is stored
    const [row] = await tx.select().from(invitations);
    expect(row?.tokenHash).not.toContain(token);
    expect(row?.email).toBe("uus.elanik@example.test");

    expect(await findInvitation(tx, token)).toMatchObject({
      state: "valid",
      relation: "resident",
      apartmentNumber: "1",
      inviterName: "Mari Tamm",
    });

    const accepted = await acceptInvitation(tx, token, {
      name: "Uus Elanik",
      locale: "ru",
    });
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, accepted.userId));
    expect(user).toMatchObject({ name: "Uus Elanik", locale: "ru" });
    const [membership] = await tx
      .select()
      .from(apartmentMembers)
      .where(eq(apartmentMembers.userId, accepted.userId));
    expect(membership).toMatchObject({
      relation: "resident",
      addedBy: owner.id,
    });

    expect((await findInvitation(tx, token))?.state).toBe("accepted");
    await expect(
      tx.transaction((sp) =>
        acceptInvitation(sp, token, { name: "Again", locale: "en" }),
      ),
    ).rejects.toBeInstanceOf(InvitationNotValidError);
  });

  test("a new invitation replaces the pending one", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const chairman = await createUser(tx);
    const target = { kind: "building_role", role: "board_member" } as const;
    const first = await createInvitation(tx, {
      buildingId,
      email: "board@example.test",
      target,
      invitedBy: chairman.id,
    });
    await createInvitation(tx, {
      buildingId,
      email: "board@example.test",
      target,
      invitedBy: chairman.id,
    });
    const token = first.status === "created" ? first.token : "";
    expect((await findInvitation(tx, token))?.state).toBe("revoked");
  });

  test("no invitation for someone who already has the role", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const member = await createUser(tx, { email: "member@example.test" });
    await addBuildingRole(tx, {
      buildingId,
      userId: member.id,
      role: "board_member",
    });
    expect(
      await createInvitation(tx, {
        buildingId,
        email: "member@example.test",
        target: { kind: "building_role", role: "board_member" },
        invitedBy: member.id,
      }),
    ).toEqual({ status: "already_member" });
  });

  test("an expired invitation cannot be accepted", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const admin = await createUser(tx);
    const result = await createInvitation(tx, {
      buildingId,
      email: "late@example.test",
      target: { kind: "building_role", role: "accountant" },
      invitedBy: admin.id,
    });
    const token = result.status === "created" ? result.token : "";
    await tx
      .update(invitations)
      .set({ expiresAt: new Date(Date.now() - 1000) });

    expect((await findInvitation(tx, token))?.state).toBe("expired");
    await expect(
      tx.transaction((sp) =>
        acceptInvitation(sp, token, { name: "Late", locale: "en" }),
      ),
    ).rejects.toBeInstanceOf(InvitationNotValidError);
    expect(await findInvitation(tx, "unknown-token")).toBeNull();
  });

  test("a new chairman replaces the old one", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const admin = await createUser(tx, { isSystemAdmin: true });
    await addBuildingRole(tx, { buildingId, role: "chairman" });
    const result = await createInvitation(tx, {
      buildingId,
      email: "new.chair@example.test",
      target: { kind: "building_role", role: "chairman" },
      invitedBy: admin.id,
    });
    const token = result.status === "created" ? result.token : "";
    const { userId } = await acceptInvitation(tx, token, {
      name: "New Chair",
      locale: "et",
    });

    const chairs = await tx
      .select({ userId: buildingRoles.userId })
      .from(buildingRoles)
      .where(
        and(
          eq(buildingRoles.buildingId, buildingId),
          eq(buildingRoles.role, "chairman"),
        ),
      );
    expect(chairs).toEqual([{ userId }]);
  });

  test("the first owner becomes the representative; a later one only if asked", async ({
    tx,
  }) => {
    const { buildingId, apartments } = await createBuilding(tx);
    const apartmentId = apartments[0]!.id;
    const board = await createUser(tx);
    const invite = async (email: string, makeRepresentative = false) => {
      const r = await createInvitation(tx, {
        buildingId,
        email,
        target: {
          kind: "apartment_member",
          relation: "owner",
          apartmentId,
          makeRepresentative,
        },
        invitedBy: board.id,
      });
      return acceptInvitation(tx, r.status === "created" ? r.token : "", {
        name: email,
        locale: "en",
      });
    };

    const first = await invite("first@example.test");
    const second = await invite("second@example.test");
    const representatives = () =>
      tx
        .select({ userId: apartmentMembers.userId })
        .from(apartmentMembers)
        .where(
          and(
            eq(apartmentMembers.apartmentId, apartmentId),
            eq(apartmentMembers.isVotingRepresentative, true),
            isNull(apartmentMembers.validTo),
          ),
        );
    expect(await representatives()).toEqual([{ userId: first.userId }]);
    expect(second.userId).not.toBe(first.userId);

    const third = await invite("third@example.test", true);
    expect(await representatives()).toEqual([{ userId: third.userId }]);
  });

  test("an existing (deactivated) user is reactivated, not duplicated", async ({
    tx,
  }) => {
    const { buildingId, apartments } = await createBuilding(tx);
    const old = await createUser(tx, {
      email: "back@example.test",
      isActive: false,
    });
    await addMember(tx, {
      apartmentId: apartments[1]!.id,
      userId: old.id,
      relation: "resident",
      validFrom: "2020-01-01",
      validTo: "2023-01-01",
    });
    const r = await createInvitation(tx, {
      buildingId,
      email: "back@example.test",
      target: {
        kind: "apartment_member",
        relation: "resident",
        apartmentId: apartments[1]!.id,
      },
      invitedBy: old.id,
    });
    expect(r.status).toBe("created");
    const { userId } = await acceptInvitation(
      tx,
      r.status === "created" ? r.token : "",
      { name: "Ignored", locale: "en" },
    );
    expect(userId).toBe(old.id);
    const [user] = await tx.select().from(users).where(eq(users.id, old.id));
    expect(user?.isActive).toBe(true);
  });

  test("pending invitations: listed, revoked, then gone", async ({ tx }) => {
    const { buildingId, apartments } = await createBuilding(tx);
    const chairman = await createUser(tx);
    const created = await createInvitation(tx, {
      buildingId,
      email: "resident@example.test",
      target: {
        kind: "apartment_member",
        relation: "resident",
        apartmentId: apartments[2]!.id,
      },
      invitedBy: chairman.id,
    });
    const accepted = await createInvitation(tx, {
      buildingId,
      email: "accountant@example.test",
      target: { kind: "building_role", role: "accountant" },
      invitedBy: chairman.id,
    });
    await acceptInvitation(
      tx,
      accepted.status === "created" ? accepted.token : "",
      { name: "Accountant", locale: "en" },
    );

    const list = await listPendingInvitations(tx, buildingId);
    expect(list).toMatchObject([
      {
        email: "resident@example.test",
        apartmentNumber: "3",
        target: {
          kind: "apartment_member",
          relation: "resident",
          apartmentId: apartments[2]!.id,
        },
      },
    ]);
    const id = list[0]!.id;
    expect(await findPendingInvitation(tx, id)).toEqual({
      buildingId,
      target: list[0]!.target,
    });

    await revokeInvitation(tx, id);
    expect(await listPendingInvitations(tx, buildingId)).toEqual([]);
    expect(await findPendingInvitation(tx, id)).toBeNull();
    const token = created.status === "created" ? created.token : "";
    expect((await findInvitation(tx, token))?.state).toBe("revoked");
  });
});
