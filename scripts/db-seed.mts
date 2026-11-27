// npm run db:seed — pilot building Ahtme mnt 35 with fictional people.
// Fails if it exists already; `npm run db:reset` starts from scratch.
import { createDb } from "@/db/client";
import { seedPilotBuilding, SEED_LOGINS } from "@/db/seed/pilot";

const { db, close } = createDb();
try {
  const summary = await seedPilotBuilding(db);
  console.log("Seeded pilot building:", summary);
  console.log("Logins:", Object.values(SEED_LOGINS).join(", "));
} finally {
  await close();
}
