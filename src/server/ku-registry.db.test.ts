import { describe, expect } from "vitest";
import { dbTest as test } from "@/test/db";
import { createBuilding } from "@/test/factories";
import { getStoredKu, setBuildingKu } from "./ku-registry";

describe("KÜ of a building", () => {
  test("read and replaced", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    await setBuildingKu(tx, buildingId, {
      kuName: "Tallinn, Narva mnt 5 korteriühistu",
      kuRegCode: "80000006",
    });
    expect(await getStoredKu(tx, buildingId)).toEqual({
      kuName: "Tallinn, Narva mnt 5 korteriühistu",
      kuRegCode: "80000006",
    });
    expect(await getStoredKu(tx, crypto.randomUUID())).toBeNull();
  });
});
