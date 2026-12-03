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
      where b.ku_reg_code = '80000000' and a.number = ${apartmentNumber}`,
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
      where b.id = a.building_id and b.ku_reg_code = '80000000'
        and a.number = ${number}`,
  );
}

/** Creates a user with a role or an apartment in the seeded pilot building. */
export async function addPilotPerson(
  email: string,
  name: string,
  place:
    | { role: "board_member" | "accountant" }
    | {
        apartmentNumber: string;
        relation: "owner" | "resident";
        representative?: boolean;
      },
) {
  await withDb(async (sql) => {
    const [user] = await sql<{ id: string }[]>`
      insert into users (id, name, email, email_verified)
      values (gen_random_uuid()::text, ${name}, ${email}, true)
      returning id`;
    if ("role" in place) {
      await sql`
        insert into building_roles (building_id, user_id, role)
        select id, ${user!.id}, ${place.role} from buildings
        where ku_reg_code = '80000000'`;
    } else {
      await sql`
        insert into apartment_members
          (apartment_id, user_id, relation, is_voting_representative)
        select a.id, ${user!.id}, ${place.relation},
          ${place.representative ?? false}
        from apartments a join buildings b on b.id = a.building_id
        where b.ku_reg_code = '80000000' and a.number = ${place.apartmentNumber}`;
    }
  });
}

/** The stored rules of the pilot building (to restore them after a test). */
export async function getPilotRules(): Promise<unknown> {
  return withDb(async (sql) => {
    const [row] = await sql<{ rules: unknown }[]>`
      select r.rules from building_rules r
      join buildings b on b.id = r.building_id
      where b.ku_reg_code = '80000000'`;
    return row?.rules;
  });
}

export async function setPilotRules(rules: unknown) {
  await withDb(
    (sql) => sql`
      update building_rules r set rules = ${sql.json(rules as never)}
      from buildings b
      where b.id = r.building_id and b.ku_reg_code = '80000000'`,
  );
}

/** The id of an apartment of the seeded pilot building. */
export async function pilotApartmentId(number: string): Promise<string> {
  return withDb(async (sql) => {
    const [row] = await sql<{ id: string }[]>`
      select a.id from apartments a join buildings b on b.id = a.building_id
      where b.ku_reg_code = '80000000' and a.number = ${number}`;
    return row!.id;
  });
}

/**
 * Adds an announcement to the seeded pilot building, by the chairman.
 * `staircase` null = the whole building.
 */
export async function addPilotAnnouncement({
  title,
  body = "Test announcement.",
  staircase = null,
  visibleUntil = null,
}: {
  title: string;
  body?: string;
  staircase?: number | null;
  visibleUntil?: string | null;
}): Promise<string> {
  return withDb(async (sql) => {
    const [row] = await sql<{ id: string }[]>`
      insert into announcements
        (building_id, staircase_id, title, body, visible_until, author_id)
      select b.id,
        (select s.id from staircases s
         where s.building_id = b.id and s.number = ${staircase}),
        ${title}, ${body}, ${visibleUntil},
        (select id from users where email = 'chairman@example.test')
      from buildings b where b.ku_reg_code = '80000000'
      returning id`;
    return row!.id;
  });
}

export async function deleteAnnouncementsByTitle(titles: string[]) {
  await withDb(
    (sql) => sql`delete from announcements where title in ${sql(titles)}`,
  );
}

type MeterValues = Partial<Record<"cold_water" | "hot_water" | "gas", number>>;

/**
 * Sets an apartment's readings of the pilot building for a month (replaces
 * what was there), as submitted in the app by the chairman.
 */
export async function setPilotReadings(
  apartmentNumber: string,
  period: string,
  values: MeterValues,
) {
  await withDb(async (sql) => {
    await sql.begin(async (tx) => {
      await tx`
        delete from reading_submissions s using apartments a, buildings b
        where s.apartment_id = a.id and b.id = a.building_id
          and b.ku_reg_code = '80000000' and a.number = ${apartmentNumber}
          and s.period = ${period}`;
      const [s] = await tx<{ id: string; apartment_id: string }[]>`
        insert into reading_submissions
          (apartment_id, period, channel, reading_date, submitted_by)
        select a.id, ${period}, 'app', ${`${period}-20`},
          (select id from users where email = 'chairman@example.test')
        from apartments a join buildings b on b.id = a.building_id
        where b.ku_reg_code = '80000000' and a.number = ${apartmentNumber}
        returning id, apartment_id`;
      for (const [type, value] of Object.entries(values)) {
        await tx`
          insert into meter_readings (submission_id, meter_id, value)
          select ${s!.id}, m.id, ${value} from meters m
          where m.apartment_id = ${s!.apartment_id} and m.type = ${type}
            and m.is_active`;
      }
    });
  });
}

export async function deletePilotReadings(
  apartmentNumber: string,
  period: string,
) {
  await withDb(
    (sql) => sql`
      delete from reading_submissions s using apartments a, buildings b
      where s.apartment_id = a.id and b.id = a.building_id
        and b.ku_reg_code = '80000000' and a.number = ${apartmentNumber}
        and s.period = ${period}`,
  );
}

/**
 * Adds a document to the pilot building with one version, by the chairman.
 * The file row points to nothing on disk: enough for lists and visibility.
 */
export async function addPilotDocument({
  title,
  visibility = "residents",
  category = "other",
}: {
  title: string;
  visibility?: "residents" | "owners" | "board";
  category?: string;
}): Promise<string> {
  return withDb(async (sql) => {
    const id = crypto.randomUUID();
    const [row] = await sql<{ id: string }[]>`
      with b as (select id from buildings where ku_reg_code = '80000000'),
      chair as (select id from users where email = 'chairman@example.test'),
      f as (
        insert into files
          (building_id, storage_key, original_name, mime, size_bytes, sha256, uploaded_by)
        select b.id, ${`${id.slice(0, 2)}/${id}`}, 'test.pdf', 'application/pdf',
          1000, ${"0".repeat(64)}, chair.id
        from b, chair
        returning id),
      d as (
        insert into documents (building_id, title, category, visibility, created_by)
        select b.id, ${title}, ${category}, ${visibility}, chair.id from b, chair
        returning id)
      insert into document_versions (document_id, file_id, uploaded_by)
      select d.id, f.id, chair.id from d, f, chair
      returning document_id as id`;
    return row!.id;
  });
}

/** Deletes documents with these titles and their file rows (not files on disk). */
export async function deleteDocumentsByTitle(titles: string[]) {
  await withDb(async (sql) => {
    const fileIds = await sql<{ id: string }[]>`
      select v.file_id as id from document_versions v
      join documents d on d.id = v.document_id where d.title in ${sql(titles)}`;
    await sql`delete from documents where title in ${sql(titles)}`;
    if (fileIds.length > 0)
      await sql`delete from files where id in ${sql(fileIds.map((f) => f.id))}`;
  });
}

/**
 * Adds a fault report to the seeded pilot building. `apartment` null =
 * common areas; `reporter` is a seed login e-mail.
 */
export async function addPilotFault({
  title,
  apartment = null,
  reporter = "owner@example.test",
}: {
  title: string;
  apartment?: string | null;
  reporter?: string;
}): Promise<string> {
  return withDb(async (sql) => {
    const [row] = await sql<{ id: string }[]>`
      insert into fault_reports
        (building_id, apartment_id, title, description, category, reporter_id)
      select b.id,
        (select a.id from apartments a
          where a.building_id = b.id and a.number = ${apartment}),
        ${title}, 'Test fault.', 'other',
        (select id from users where email = ${reporter})
      from buildings b where b.ku_reg_code = '80000000'
      returning id`;
    return row!.id;
  });
}

/** Deletes fault reports created by tests (with their photos' file rows). */
export async function deleteFaultsByTitle(titles: string[]) {
  await withDb(async (sql) => {
    const fileIds = await sql<{ id: string }[]>`
      select p.file_id as id from fault_report_photos p
      join fault_reports r on r.id = p.report_id where r.title in ${sql(titles)}`;
    await sql`delete from fault_reports where title in ${sql(titles)}`;
    if (fileIds.length > 0)
      await sql`delete from files where id in ${sql(fileIds.map((f) => f.id))}`;
  });
}

/** Removes the accounts of the pilot building at outside services. */
export async function deletePilotCredentials() {
  await withDb(
    (sql) => sql`
      delete from building_credentials c using buildings b
      where b.id = c.building_id and b.ku_reg_code = '80000000'`,
  );
}

/** The KÜ name of the pilot building (to restore it after a test). */
export async function getPilotKuName(): Promise<string> {
  return withDb(async (sql) => {
    const [row] = await sql<{ ku_name: string }[]>`
      select ku_name from buildings where ku_reg_code = '80000000'`;
    return row?.ku_name ?? "";
  });
}

export async function setPilotKuName(name: string) {
  await withDb(
    (sql) =>
      sql`update buildings set ku_name = ${name} where ku_reg_code = '80000000'`,
  );
}
