// npm run db:reset — DELETES ALL DATA in the dev database (DATABASE_URL),
// recreates the schema from migrations and seeds the pilot building.
// Refuses in production and on non-local hosts (src/db/reset.ts).
import { createDb } from "@/db/client";
import { resetDatabase } from "@/db/reset";
import { seedPilotBuilding } from "@/db/seed/pilot";

const url = process.env.DATABASE_URL;
console.log(`Resetting ${url ? new URL(url).pathname.slice(1) : "?"} ...`);
await resetDatabase(url);

const { db, close } = createDb(url);
try {
  console.log("Seeded pilot building:", await seedPilotBuilding(db));
} finally {
  await close();
}
