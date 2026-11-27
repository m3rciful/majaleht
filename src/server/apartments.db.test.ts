import { and, eq, isNull, sql } from "drizzle-orm";
import { describe, expect } from "vitest";
import { apartmentMembers, apartments } from "@/db/schema";
import { dbTest as test } from "@/test/db";
import { addMember, createBuilding, createUser } from "@/test/factories";
import {
  endMembership,
  findActiveMember,
  getApartment,
  listBuildingApartments,
  setMemberPermissions,
  setVotingRepresentative,
  updateApartment,
} from "./apartments";

describe("apartments", () => {
  test("listed by staircase, top floor first, with member counts", async ({
    tx,
  }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    await addMember(tx, { apartmentId: rows[0]!.id, relation: "owner" });
    await addMember(tx, { apartmentId: rows[0]!.id, relation: "resident" });
    await addMember(tx, {
      apartmentId: rows[0]!.id,
      relation: "resident",
      validFrom: "2020-01-01",
      validTo: "2021-01-01", // moved out: not counted
    });

    const [staircase] = await listBuildingApartments(tx, buildingId);
    expect(staircase?.number).toBe(1);
    expect(staircase?.apartments.map((a) => [a.number, a.floor])).toEqual([
      ["3", 2],
      ["4", 2],
      ["1", 1],
      ["2", 1],
    ]);
    expect(staircase?.apartments[2]).toMatchObject({
      number: "1",
      owners: 1,
      residents: 1,
    });
  });

  test("edit saves values and records a status change", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx);
    const id = rows[0]!.id;
    const chairman = await createUser(tx);
    const owner = await createUser(tx, { name: "Mari Tamm" });
    await addMember(tx, {
      apartmentId: id,
      userId: owner.id,
      relation: "owner",
      isVotingRepresentative: true,
    });

    const edit = {
      rooms: 2,
      areaM2: 54.3,
      shareNumerator: 543,
      shareDenominator: 40000,
      status: "active" as const,
    };
    await updateApartment(tx, id, edit, chairman.id);
    expect(await getApartment(tx, id)).toMatchObject({
      ...edit,
      staircaseNumber: 1,
      members: [
        { name: "Mari Tamm", relation: "owner", isVotingRepresentative: true },
      ],
    });
    const status = () =>
      tx
        .select({
          at: apartments.statusChangedAt,
          by: apartments.statusChangedBy,
        })
        .from(apartments)
        .where(eq(apartments.id, id));
    expect(await status()).toEqual([{ at: null, by: null }]);

    await updateApartment(tx, id, { ...edit, status: "vacant" }, chairman.id);
    const [changed] = await status();
    expect(changed?.by).toBe(chairman.id);
    expect(changed?.at).toBeInstanceOf(Date);
    expect(await getApartment(tx, crypto.randomUUID())).toBeNull();
  });

  test("another owner becomes the voting representative", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx);
    const id = rows[0]!.id;
    const first = await addMember(tx, {
      apartmentId: id,
      relation: "owner",
      isVotingRepresentative: true,
    });
    const second = await addMember(tx, { apartmentId: id, relation: "owner" });
    const resident = await addMember(tx, {
      apartmentId: id,
      relation: "resident",
    });

    expect(await setVotingRepresentative(tx, second.id)).toBe(true);
    const reps = async () =>
      (await getApartment(tx, id))!.members
        .filter((m) => m.isVotingRepresentative)
        .map((m) => m.id);
    expect(await reps()).toEqual([second.id]);

    // Only a current owner
    expect(await setVotingRepresentative(tx, resident.id)).toBe(false);
    await endMembership(tx, first.id);
    expect(await setVotingRepresentative(tx, first.id)).toBe(false);
    expect(await reps()).toEqual([second.id]);
  });

  test("removing a person keeps the row with an end date", async ({ tx }) => {
    const { buildingId, apartments: rows } = await createBuilding(tx);
    const id = rows[0]!.id;
    const owner = await addMember(tx, {
      apartmentId: id,
      relation: "owner",
      validFrom: "2020-01-01",
    });
    expect(await findActiveMember(tx, owner.id)).toEqual({
      apartmentId: id,
      buildingId,
      userId: owner.userId,
      relation: "owner",
    });

    expect(await endMembership(tx, owner.id)).toBe(true);
    const [row] = await tx
      .select({
        endedToday: sql<boolean>`${apartmentMembers.validTo} = current_date`,
      })
      .from(apartmentMembers)
      .where(eq(apartmentMembers.id, owner.id));
    expect(row?.endedToday).toBe(true);
    expect((await getApartment(tx, id))!.members).toEqual([]);
    expect(await findActiveMember(tx, owner.id)).toBeNull();
    // Already removed: nothing to do
    expect(await endMembership(tx, owner.id)).toBe(false);

    // Someone added today can be removed today
    const resident = await addMember(tx, {
      apartmentId: id,
      relation: "resident",
    });
    expect(await endMembership(tx, resident.id)).toBe(true);
  });

  test("when the representative leaves, the only other owner takes over", async ({
    tx,
  }) => {
    const { apartments: rows } = await createBuilding(tx);
    const [one, two] = [rows[0]!.id, rows[1]!.id];
    const owner = (apartmentId: string, isVotingRepresentative = false) =>
      addMember(tx, { apartmentId, relation: "owner", isVotingRepresentative });
    const active = (apartmentId: string) =>
      tx
        .select({ id: apartmentMembers.id })
        .from(apartmentMembers)
        .where(
          and(
            eq(apartmentMembers.apartmentId, apartmentId),
            eq(apartmentMembers.isVotingRepresentative, true),
            isNull(apartmentMembers.validTo),
          ),
        );

    const rep = await owner(one, true);
    const other = await owner(one);
    await endMembership(tx, rep.id);
    expect(await active(one)).toEqual([{ id: other.id }]);

    // Two owners remain: the board chooses
    const rep2 = await owner(two, true);
    await owner(two);
    await owner(two);
    await endMembership(tx, rep2.id);
    expect(await active(two)).toEqual([]);
  });

  test("member permissions are replaced as a set", async ({ tx }) => {
    const { apartments: rows } = await createBuilding(tx);
    const id = rows[0]!.id;
    const owner = await createUser(tx);
    const resident = await addMember(tx, {
      apartmentId: id,
      relation: "resident",
    });
    const permissions = async () =>
      (await getApartment(tx, id))!.members[0]!.permissions.sort();

    await setMemberPermissions(
      tx,
      resident.id,
      ["members.invite", "documents.owners"],
      owner.id,
    );
    expect(await permissions()).toEqual(["documents.owners", "members.invite"]);
    await setMemberPermissions(
      tx,
      resident.id,
      ["documents.owners", "votes.cast"],
      owner.id,
    );
    expect(await permissions()).toEqual(["documents.owners", "votes.cast"]);
    await setMemberPermissions(tx, resident.id, [], owner.id);
    expect(await permissions()).toEqual([]);
  });
});
