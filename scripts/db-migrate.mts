// npm run db:migrate — applies pending migrations to DATABASE_URL.
// The app also does this on start (src/instrumentation.ts).
import { runMigrations } from "@/db/migrate";

await runMigrations();
console.log("Migrations applied");
