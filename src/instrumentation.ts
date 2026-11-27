// Runs once when a Next.js server starts, before it handles requests.
// Applies database migrations, so `docker compose up` (and `npm run dev`)
// always works with an up-to-date schema.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { runMigrations } = await import("./db/migrate");
  await runMigrations();
}
