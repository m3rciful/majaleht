import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { apartments } from "@/db/schema";
import { dbTest as test } from "@/test/db";
import { addMember, createBuilding, createUser } from "@/test/factories";
import {
  getApartment,
  listBuildingApartments,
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
});
