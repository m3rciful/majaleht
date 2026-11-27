import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { buildingRules } from "@/db/schema";
import { defaultBuildingRules } from "@/lib/building/rules";
import { dbTest as test } from "@/test/db";
import { createBuilding, createUser } from "@/test/factories";
import { getBuildingRules, saveBuildingRules } from "./building-rules";

describe("building rules", () => {
  test("saved and read back, also without a stored row", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    await tx
      .delete(buildingRules)
      .where(eq(buildingRules.buildingId, buildingId));
    expect(await getBuildingRules(tx, buildingId)).toEqual(
      defaultBuildingRules(),
    );

    const rules = { ...defaultBuildingRules(), readingsDeadlineDay: 25 };
    await saveBuildingRules(tx, buildingId, rules, user.id);
    await saveBuildingRules(
      tx,
      buildingId,
      { ...rules, votingRule: "by_share" },
      user.id,
    );
    expect(await getBuildingRules(tx, buildingId)).toMatchObject({
      readingsDeadlineDay: 25,
      votingRule: "by_share",
    });
    const [row] = await tx
      .select({ updatedBy: buildingRules.updatedBy })
      .from(buildingRules)
      .where(eq(buildingRules.buildingId, buildingId));
    expect(row?.updatedBy).toBe(user.id);
  });
});
