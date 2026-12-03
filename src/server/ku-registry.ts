// The KÜ of a building as stored, and its update from Äriregister. No
// permission checks here: the actions check `building.manage`.
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { buildings } from "@/db/schema";
import type { StoredKu } from "@/lib/building/ku-registry";

export async function getStoredKu(
  db: DbOrTx,
  buildingId: string,
): Promise<StoredKu | null> {
  const [row] = await db
    .select({ kuName: buildings.kuName, kuRegCode: buildings.kuRegCode })
    .from(buildings)
    .where(eq(buildings.id, buildingId));
  return row ?? null;
}

export async function setBuildingKu(
  db: DbOrTx,
  buildingId: string,
  ku: { kuName: string; kuRegCode: string },
): Promise<void> {
  await db.update(buildings).set(ku).where(eq(buildings.id, buildingId));
}
