// A copy of live data for development: replaces what identifies people
// (names, e-mail addresses, phones) and removes accounts at outside
// services and sign-ins. Free text (fault reports, comments) and uploaded
// files stay as they are.
import { sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";

export async function anonymizePersonalData(db: DbOrTx): Promise<void> {
  await db.execute(sql`
    with numbered as (
      select id, row_number() over (order by created_at, id) as n from users
    )
    update users u
    set name = 'Person ' || numbered.n,
        email = 'person-' || numbered.n || '@example.test',
        phone = null,
        image = null
    from numbered
    where numbered.id = u.id`);
  await db.execute(sql`
    update invitations
    set email = 'invited-' || left(id::text, 8) || '@example.test'`);
  await db.execute(sql`
    update accounts
    set access_token = null, refresh_token = null, id_token = null,
        password = null`);
  await db.execute(sql`delete from building_credentials`);
  await db.execute(sql`delete from sessions`);
  await db.execute(sql`delete from verifications`);
}

export type Login = { email: string; name: string; role: string };

/** A few people to sign in as after a restore: admins, the board, owners. */
export async function sampleLogins(db: DbOrTx): Promise<Login[]> {
  return db.execute<Login>(sql`
    (select email, name, 'system admin' as role from users
     where is_system_admin and is_active order by email limit 3)
    union all
    (select distinct on (r.role) u.email, u.name, r.role::text
     from building_roles r join users u on u.id = r.user_id
     where u.is_active order by r.role, u.email)
    union all
    (select distinct on (m.relation) u.email, u.name, m.relation::text
     from apartment_members m join users u on u.id = m.user_id
     where u.is_active and m.valid_to is null
     order by m.relation, u.email)`) as unknown as Promise<Login[]>;
}
