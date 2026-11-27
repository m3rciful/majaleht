import { describe, expect } from "vitest";
import { dbTest as test } from "@/test/db";
import {
  addBuildingRole,
  addMember,
  createBuilding,
  createUser,
} from "@/test/factories";
import { getUserBuildings } from "./user-buildings";

describe("getUserBuildings", () => {
  test("combines board roles and apartment memberships", async ({ tx }) => {
    const user = await createUser(tx);
    const managed = await createBuilding(tx);
    const home = await createBuilding(tx);

    await addBuildingRole(tx, {
      buildingId: managed.buildingId,
      userId: user.id,
      role: "chairman",
    });
    await addMember(tx, {
      apartmentId: home.apartments[1]!.id,
      userId: user.id,
      relation: "owner",
      isVotingRepresentative: true,
    });

    const result = await getUserBuildings(tx, user.id);
    expect(result).toHaveLength(2);
    expect(result.find((b) => b.id === managed.buildingId)).toMatchObject({
      roles: ["chairman"],
      apartments: [],
    });
    expect(result.find((b) => b.id === home.buildingId)).toMatchObject({
      roles: [],
      apartments: [
        { number: "2", relation: "owner", isVotingRepresentative: true },
      ],
    });
  });

  test("lists a building once for several roles", async ({ tx }) => {
    const user = await createUser(tx);
    const { buildingId, apartments } = await createBuilding(tx);
    await addBuildingRole(tx, {
      buildingId,
      userId: user.id,
      role: "chairman",
    });
    await addMember(tx, {
      apartmentId: apartments[0]!.id,
      userId: user.id,
      relation: "owner",
    });

    const result = await getUserBuildings(tx, user.id);
    expect(result).toHaveLength(1);
    expect(result[0]?.roles).toEqual(["chairman"]);
    expect(result[0]?.apartments).toHaveLength(1);
  });

  test("ignores memberships that have ended", async ({ tx }) => {
    const user = await createUser(tx);
    const { apartments } = await createBuilding(tx);
    await addMember(tx, {
      apartmentId: apartments[0]!.id,
      userId: user.id,
      relation: "resident",
      validFrom: "2020-01-01",
      validTo: "2024-06-30",
    });

    expect(await getUserBuildings(tx, user.id)).toEqual([]);
  });
});
