import { sql } from "drizzle-orm";
import { describe, expect } from "vitest";
import { dbTest as test } from "@/test/db";
import { createBuilding, createUser } from "@/test/factories";
import {
  deleteBuildingCredential,
  getBuildingCredential,
  saveBuildingCredential,
} from "./building-credentials";

describe("building credentials", () => {
  test("saved encrypted, read back, replaced and deleted", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    const user = await createUser(tx);
    expect(await getBuildingCredential(tx, buildingId, "rik")).toBeNull();

    await saveBuildingCredential(
      tx,
      buildingId,
      "rik",
      { login: "first", secret: "secret-1" },
      user.id,
    );
    await saveBuildingCredential(
      tx,
      buildingId,
      "rik",
      { login: "second", secret: "secret-2" },
      user.id,
    );
    expect(await getBuildingCredential(tx, buildingId, "rik")).toMatchObject({
      login: "second",
      secret: "secret-2",
      updatedByName: user.name,
    });
    const stored = await tx.execute<{ secret_encrypted: string }>(
      sql`select secret_encrypted from building_credentials`,
    );
    expect(stored.map((r) => r.secret_encrypted).join()).not.toContain(
      "secret-2",
    );

    await deleteBuildingCredential(tx, buildingId, "rik");
    expect(await getBuildingCredential(tx, buildingId, "rik")).toBeNull();
  });

  test("an unreadable secret is reported, not thrown", async ({ tx }) => {
    const { buildingId } = await createBuilding(tx);
    await tx.execute(
      sql`insert into building_credentials
            (building_id, provider, login, secret_encrypted)
          values (${buildingId}, 'rik', 'user', 'v1.bad.bad.bad')`,
    );
    expect(await getBuildingCredential(tx, buildingId, "rik")).toMatchObject({
      login: "user",
      secret: null,
    });
  });
});
