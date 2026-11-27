// Direct database access for test cleanup (the same database as the app
// under test: dev db locally, ku_test in CI).
import postgres from "postgres";

export async function deleteBuildingsByAddress(address: string) {
  const sql = postgres(process.env.DATABASE_URL!, {
    max: 1,
    onnotice: () => {},
  });
  try {
    // Cascades to staircases, apartments, meters, roles, rules
    await sql`delete from buildings where address = ${address}`;
  } finally {
    await sql.end();
  }
}
