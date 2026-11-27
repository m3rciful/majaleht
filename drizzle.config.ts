import { defineConfig } from "drizzle-kit";

// drizzle-kit: `npm run db:generate` writes SQL migrations to drizzle/
// from the schema; `npm run db:studio` opens Drizzle Studio.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
