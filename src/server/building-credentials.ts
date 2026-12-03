// Accounts of a building at outside services (`building_credentials`). No
// permission checks here: the page and the actions check `building.manage`.
import { and, eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { buildingCredentials, users } from "@/db/schema";
import type { CredentialProvider } from "@/db/schema/enums";
import { decryptSecret, encryptSecret } from "./secrets";

export type BuildingCredential = {
  login: string;
  /** null: stored, but cannot be read (BETTER_AUTH_SECRET changed). */
  secret: string | null;
  updatedAt: Date;
  updatedByName: string | null;
};

export async function getBuildingCredential(
  db: DbOrTx,
  buildingId: string,
  provider: CredentialProvider,
): Promise<BuildingCredential | null> {
  const [row] = await db
    .select({
      login: buildingCredentials.login,
      secretEncrypted: buildingCredentials.secretEncrypted,
      updatedAt: buildingCredentials.updatedAt,
      updatedByName: users.name,
    })
    .from(buildingCredentials)
    .leftJoin(users, eq(users.id, buildingCredentials.updatedBy))
    .where(
      and(
        eq(buildingCredentials.buildingId, buildingId),
        eq(buildingCredentials.provider, provider),
      ),
    );
  if (!row) return null;
  const { secretEncrypted, ...rest } = row;
  return { ...rest, secret: decryptSecret(secretEncrypted) };
}

/** Saves the account (replaces the one stored before). */
export async function saveBuildingCredential(
  db: DbOrTx,
  buildingId: string,
  provider: CredentialProvider,
  { login, secret }: { login: string; secret: string },
  userId: string,
): Promise<void> {
  const values = {
    login,
    secretEncrypted: encryptSecret(secret),
    updatedBy: userId,
    updatedAt: new Date(),
  };
  await db
    .insert(buildingCredentials)
    .values({ buildingId, provider, ...values })
    .onConflictDoUpdate({
      target: [buildingCredentials.buildingId, buildingCredentials.provider],
      set: values,
    });
}

export async function deleteBuildingCredential(
  db: DbOrTx,
  buildingId: string,
  provider: CredentialProvider,
): Promise<void> {
  await db
    .delete(buildingCredentials)
    .where(
      and(
        eq(buildingCredentials.buildingId, buildingId),
        eq(buildingCredentials.provider, provider),
      ),
    );
}
