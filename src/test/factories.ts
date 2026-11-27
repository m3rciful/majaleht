// Test data factories for `*.db.test.ts`. Each creates the minimum valid row
// and accepts overrides; unique values (emails, numbers) are generated.
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  apartmentMembers,
  apartments,
  buildingRoles,
  staircases,
  users,
} from "@/db/schema";
import { generateBuildingLayout } from "@/lib/building/layout";
import { createBuildingWithStructure } from "@/server/buildings";

let counter = 0;
const next = () => ++counter;

export async function createUser(
  db: DbOrTx,
  overrides: Partial<typeof users.$inferInsert> = {},
) {
  const n = next();
  const [user] = await db
    .insert(users)
    .values({
      id: crypto.randomUUID(),
      name: `Test User ${n}`,
      email: `user-${n}-${crypto.randomUUID()}@example.test`,
      ...overrides,
    })
    .returning();
  return user!;
}

/**
 * A building with one staircase: `floors` × `perFloor` apartments numbered
 * from 1, each with the default meters. Returns ids for convenience.
 */
export async function createBuilding(
  db: DbOrTx,
  { floors = 2, perFloor = 2 }: { floors?: number; perFloor?: number } = {},
) {
  const layout = generateBuildingLayout([
    { floors, floorLayout: Array.from({ length: perFloor }, () => ({})) },
  ]);
  const buildingId = await createBuildingWithStructure(db, {
    building: { kuName: `Test KÜ ${next()}`, address: "Testi 1, Tallinn" },
    staircases: layout,
  });
  const [staircase] = await db
    .select()
    .from(staircases)
    .where(eq(staircases.buildingId, buildingId));
  const rows = await db
    .select()
    .from(apartments)
    .where(eq(apartments.buildingId, buildingId))
    .orderBy(apartments.floor, apartments.position);
  return { buildingId, staircase: staircase!, apartments: rows };
}

export async function addMember(
  db: DbOrTx,
  values: Omit<typeof apartmentMembers.$inferInsert, "userId"> & {
    userId?: string;
  },
) {
  const userId = values.userId ?? (await createUser(db)).id;
  const [member] = await db
    .insert(apartmentMembers)
    .values({ ...values, userId })
    .returning();
  return member!;
}

export async function addBuildingRole(
  db: DbOrTx,
  values: Omit<typeof buildingRoles.$inferInsert, "userId"> & {
    userId?: string;
  },
) {
  const userId = values.userId ?? (await createUser(db)).id;
  const [role] = await db
    .insert(buildingRoles)
    .values({ ...values, userId })
    .returning();
  return role!;
}
