// Direct database access for test setup and cleanup (the same database as
// the app under test: dev db locally, ku_test in CI).
import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";

async function withDb<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(process.env.DATABASE_URL!, {
    max: 1,
    onnotice: () => {},
  });
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

export async function deleteBuildingsByAddress(address: string) {
  // Cascades to staircases, apartments, meters, roles, rules
  await withDb((sql) => sql`delete from buildings where address = ${address}`);
}

/** Deletes a test user; memberships and roles cascade. */
export async function deleteUserByEmail(email: string) {
  await withDb(async (sql) => {
    await sql`delete from invitations where email = ${email}`;
    await sql`delete from users where email = ${email}`;
  });
}

/**
 * Invites `email` as a resident of an apartment of the seeded pilot building,
 * the way src/server/invitations.ts stores it. Returns the link token.
 */
export async function inviteResidentToPilot(
  email: string,
  apartmentNumber: string,
  { expired = false } = {},
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  await withDb(
    (sql) => sql`
      insert into invitations
        (building_id, email, kind, relation, apartment_id, token_hash,
         expires_at, invited_by)
      select a.building_id, ${email}, 'apartment_member', 'resident', a.id,
        ${hash},
        now() + ${expired ? "-1 day" : "14 days"}::interval,
        (select id from users where email = 'owner@example.test')
      from apartments a join buildings b on b.id = a.building_id
      where b.ku_reg_code = '80015524' and a.number = ${apartmentNumber}`,
  );
  return token;
}

/** Resets an apartment of the pilot building to how the seed left it. */
export async function resetPilotApartment(number: string) {
  await withDb(
    (sql) => sql`
      update apartments a set rooms = null, area_m2 = null,
        share_numerator = null, share_denominator = null,
        status = 'active', status_changed_at = null, status_changed_by = null
      from buildings b
      where b.id = a.building_id and b.ku_reg_code = '80015524'
        and a.number = ${number}`,
  );
}
