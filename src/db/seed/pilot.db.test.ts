import { and, eq, sql } from "drizzle-orm";
import { describe, expect } from "vitest";
import {
  apartmentMembers,
  apartments,
  buildingRoles,
  meters,
  staircases,
  users,
} from "@/db/schema";
import { dbTest as test } from "@/test/db";
import { SEED_LOGINS, seedPilotBuilding } from "./pilot";

describe("pilot building seed", () => {
  test("has the structure of the pilot building", async ({ tx }) => {
    const { buildingId } = await seedPilotBuilding(tx);

    const perStaircase = await tx
      .select({
        number: staircases.number,
        first: staircases.firstApartmentNumber,
        count: sql<number>`count(${apartments.id})::int`,
        last: sql<number>`max(${apartments.number}::int)`,
      })
      .from(staircases)
      .innerJoin(apartments, eq(apartments.staircaseId, staircases.id))
      .where(eq(staircases.buildingId, buildingId))
      .groupBy(staircases.id)
      .orderBy(staircases.number);

    expect(perStaircase).toEqual([
      { number: 1, first: 1, count: 15, last: 15 },
      { number: 2, first: 16, count: 10, last: 25 },
      { number: 3, first: 26, count: 15, last: 40 },
      { number: 4, first: 41, count: 10, last: 50 },
      { number: 5, first: 51, count: 15, last: 65 },
    ]);

    const [meterCount] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(meters)
      .innerJoin(apartments, eq(apartments.id, meters.apartmentId))
      .where(eq(apartments.buildingId, buildingId));
    expect(meterCount?.n).toBe(65 * 3);
  });

  test("every occupied apartment has exactly one voting representative", async ({
    tx,
  }) => {
    const { buildingId } = await seedPilotBuilding(tx);
    const rows = await tx
      .select({
        status: apartments.status,
        representatives: sql<number>`count(${apartmentMembers.id}) filter (where ${apartmentMembers.isVotingRepresentative})::int`,
        members: sql<number>`count(${apartmentMembers.id})::int`,
      })
      .from(apartments)
      .leftJoin(
        apartmentMembers,
        eq(apartmentMembers.apartmentId, apartments.id),
      )
      .where(eq(apartments.buildingId, buildingId))
      .groupBy(apartments.id);

    const occupied = rows.filter((r) => r.status === "active");
    const vacant = rows.filter((r) => r.status === "vacant");
    expect(occupied).toHaveLength(61);
    expect(occupied.every((r) => r.representatives === 1)).toBe(true);
    expect(vacant.every((r) => r.members === 0)).toBe(true);
  });

  test("fixed logins exist with their roles", async ({ tx }) => {
    const { buildingId } = await seedPilotBuilding(tx);
    const roles = await tx
      .select({ email: users.email, role: buildingRoles.role })
      .from(buildingRoles)
      .innerJoin(users, eq(users.id, buildingRoles.userId))
      .where(eq(buildingRoles.buildingId, buildingId));
    expect(roles).toEqual(
      expect.arrayContaining([
        { email: SEED_LOGINS.chairman, role: "chairman" },
        { email: SEED_LOGINS.board1, role: "board_member" },
        { email: SEED_LOGINS.board2, role: "board_member" },
        { email: SEED_LOGINS.accountant, role: "accountant" },
      ]),
    );

    const [admin] = await tx
      .select()
      .from(users)
      .where(eq(users.email, SEED_LOGINS.admin));
    expect(admin?.isSystemAdmin).toBe(true);

    const [resident] = await tx
      .select({ relation: apartmentMembers.relation })
      .from(apartmentMembers)
      .innerJoin(users, eq(users.id, apartmentMembers.userId))
      .where(
        and(
          eq(users.email, SEED_LOGINS.resident),
          eq(apartmentMembers.relation, "resident"),
        ),
      );
    expect(resident).toBeDefined();
  });

  test("uses only fictional e-mail addresses", async ({ tx }) => {
    await seedPilotBuilding(tx);
    const [other] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(sql`${users.email} not like '%@example.test'`);
    expect(other?.n).toBe(0);
  });

  test("refuses to seed twice", async ({ tx }) => {
    await seedPilotBuilding(tx);
    await expect(tx.transaction((sp) => seedPilotBuilding(sp))).rejects.toThrow(
      /exists already/,
    );
  });
});
