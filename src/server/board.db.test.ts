import { describe, expect } from "vitest";
import { dbTest as test } from "@/test/db";
import { addBuildingRole, createBuilding, createUser } from "@/test/factories";
import {
  findBuildingRole,
  listBuildingRoles,
  removeBuildingRole,
} from "./board";

describe("board", () => {
  test("roles are listed by role and name, and can be removed", async ({
    tx,
  }) => {
    const { buildingId } = await createBuilding(tx);
    const other = await createBuilding(tx);
    const user = (name: string) => createUser(tx, { name });
    const accountant = await addBuildingRole(tx, {
      buildingId,
      role: "accountant",
      userId: (await user("Aino")).id,
    });
    await addBuildingRole(tx, {
      buildingId,
      role: "board_member",
      userId: (await user("Peeter")).id,
    });
    await addBuildingRole(tx, {
      buildingId,
      role: "board_member",
      userId: (await user("Kati")).id,
    });
    await addBuildingRole(tx, {
      buildingId,
      role: "chairman",
      userId: (await user("Mari")).id,
    });
    await addBuildingRole(tx, {
      buildingId: other.buildingId,
      role: "chairman",
    });

    const list = await listBuildingRoles(tx, buildingId);
    expect(list.map((r) => [r.role, r.name])).toEqual([
      ["chairman", "Mari"],
      ["board_member", "Kati"],
      ["board_member", "Peeter"],
      ["accountant", "Aino"],
    ]);
    expect(await findBuildingRole(tx, accountant.id)).toEqual({
      buildingId,
      role: "accountant",
    });

    await removeBuildingRole(tx, accountant.id);
    expect(await findBuildingRole(tx, accountant.id)).toBeNull();
    expect(await listBuildingRoles(tx, buildingId)).toHaveLength(3);
  });
});
