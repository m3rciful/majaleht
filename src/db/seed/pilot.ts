// Seed: the pilot building with its real structure (5 staircases, 65
// apartments, numbering as in the building), a fictional address and people.
// Deterministic: the same data on every run.
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import {
  announcements,
  faultReportComments,
  faultReports,
  apartmentMembers,
  apartments,
  buildingRoles,
  buildings,
  memberPermissions,
  meterReadings,
  meters,
  readingSubmissions,
  staircases,
  users,
  type MemberRelation,
} from "@/db/schema";
import {
  generateBuildingLayout,
  type StaircaseInput,
} from "@/lib/building/layout";
import { buildingToday } from "@/lib/dates";
import { periodOf, shiftPeriod } from "@/lib/readings";
import { createBuildingWithStructure } from "@/server/buildings";
import {
  createEmailRegistry,
  createHousehold,
  createRandom,
  type Household,
} from "./people";

const PILOT_REG_CODE = "80000000";

/** Fixed logins for development and e2e tests (fictional people). */
export const SEED_LOGINS = {
  admin: "admin@example.test",
  chairman: "chairman@example.test",
  board1: "board1@example.test",
  board2: "board2@example.test",
  accountant: "accountant@example.test",
  /** Only owner of apartment 2. */
  owner: "owner@example.test",
  /** Tenant in apartment 3 (owner lives elsewhere); may invite residents. */
  resident: "resident@example.test",
} as const;

// Sections: A = 3 apartments per floor, B = 2; order A, B, A, B, A; 5 floors.
// Rooms and areas per apartment are not known yet (docs/roadmap.md checklist).
const SECTION_A: StaircaseInput = { floors: 5, floorLayout: [{}, {}, {}] };
const SECTION_B: StaircaseInput = { floors: 5, floorLayout: [{}, {}] };

const VACANT = new Set(["7", "22", "38", "59"]);
/** Apartment whose first owner gets a fixed login. */
const FIXED_OWNERS: Record<string, keyof typeof SEED_LOGINS> = {
  "2": "owner",
  "12": "chairman",
  "27": "board1",
  "44": "board2",
};
/** Owner lives elsewhere, a tenant family lives in the apartment. */
const FORCED_ABSENTEE = new Set(["3"]);

export type SeedSummary = {
  buildingId: string;
  apartments: number;
  vacant: number;
  users: number;
  owners: number;
  residents: number;
};

type NewUser = typeof users.$inferInsert;
type PlannedMember = {
  apartmentId: string;
  userId: string;
  relation: MemberRelation;
  isVotingRepresentative: boolean;
};

/**
 * Creates the pilot building. Throws if it exists already (use `db:reset`).
 */
export async function seedPilotBuilding(db: DbOrTx): Promise<SeedSummary> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: buildings.id })
      .from(buildings)
      .where(eq(buildings.kuRegCode, PILOT_REG_CODE));
    if (existing.length > 0) {
      throw new Error("Pilot building exists already; run `npm run db:reset`");
    }

    const rnd = createRandom(35);
    const email = createEmailRegistry();
    const newUsers: NewUser[] = [];
    const members: PlannedMember[] = [];

    const addUser = (values: Omit<NewUser, "id">): string => {
      const id = crypto.randomUUID();
      newUsers.push({ id, emailVerified: true, ...values });
      return id;
    };
    const addPerson = (
      household: Household,
      gender: "male" | "female",
      fixedEmail?: string,
    ): string => {
      const person = household.person(gender);
      return addUser({
        name: `${person.first} ${person.last}`,
        email: fixedEmail ?? email(person),
        locale: household.locale,
      });
    };

    const adminId = addUser({
      name: "Süsteemi Administraator",
      email: SEED_LOGINS.admin,
      isSystemAdmin: true,
    });
    const accountantId = addUser({
      name: "Raamatupidaja",
      email: SEED_LOGINS.accountant,
    });
    // Users must exist before rows that reference them (status_changed_by)
    await tx.insert(users).values(newUsers.splice(0));

    const buildingId = await createBuildingWithStructure(tx, {
      building: {
        kuName: "Näidise 1 korteriühistu",
        kuRegCode: PILOT_REG_CODE,
        address: "Näidise tn 1, Näidiselinn",
        builtYear: 1986,
        floors: 5,
        hasElevator: false,
        heatingType: "central",
        energyClass: "E",
        totalApartmentAreaM2: 3515,
      },
      staircases: generateBuildingLayout([
        SECTION_A,
        SECTION_B,
        SECTION_A,
        SECTION_B,
        SECTION_A,
      ]),
    });

    const rows = await tx
      .select({ id: apartments.id, number: apartments.number })
      .from(apartments)
      .where(eq(apartments.buildingId, buildingId))
      .orderBy(sql`${apartments.number}::int`);

    await tx
      .update(apartments)
      .set({
        status: "vacant",
        statusChangedAt: new Date(),
        statusChangedBy: adminId,
      })
      .where(
        and(
          eq(apartments.buildingId, buildingId),
          inArray(apartments.number, [...VACANT]),
        ),
      );

    const roleUsers: Partial<Record<keyof typeof SEED_LOGINS, string>> = {};
    let residentPersonaId: string | undefined;

    for (const apartment of rows) {
      if (VACANT.has(apartment.number)) continue;
      const add = (
        userId: string,
        relation: MemberRelation,
        isVotingRepresentative = false,
      ) =>
        members.push({
          apartmentId: apartment.id,
          userId,
          relation,
          isVotingRepresentative,
        });

      const fixed = FIXED_OWNERS[apartment.number];
      const absentee =
        FORCED_ABSENTEE.has(apartment.number) ||
        (!fixed && rnd.random() < 0.12);

      if (absentee) {
        // Owner lives elsewhere; a tenant family lives in the apartment
        add(addPerson(createHousehold(rnd), "male"), "owner", true);
        const tenants = createHousehold(rnd);
        const isPersona = FORCED_ABSENTEE.has(apartment.number);
        const tenantId = addPerson(
          tenants,
          "female",
          isPersona ? SEED_LOGINS.resident : undefined,
        );
        if (isPersona) residentPersonaId = tenantId;
        add(tenantId, "resident");
        if (rnd.random() < 0.5) add(addPerson(tenants, "male"), "resident");
        continue;
      }

      const family = createHousehold(rnd);
      const firstGender = rnd.random() < 0.5 ? "male" : "female";
      const firstOwner = addPerson(
        family,
        firstGender,
        fixed ? SEED_LOGINS[fixed] : undefined,
      );
      if (fixed) roleUsers[fixed] = firstOwner;
      add(firstOwner, "owner", true);

      if (fixed === "owner") continue; // persona: only owner, nobody else
      const other = firstGender === "male" ? "female" : "male";
      if (rnd.random() < 0.3) add(addPerson(family, other), "owner");
      const relatives = Math.floor(rnd.random() * 3); // 0–2
      for (let i = 0; i < relatives; i++) {
        add(
          addPerson(family, rnd.random() < 0.5 ? "male" : "female"),
          "resident",
        );
      }
    }

    await tx.insert(users).values(newUsers);
    const insertedMembers = await tx
      .insert(apartmentMembers)
      .values(members.map((m) => ({ ...m, addedBy: adminId })))
      .returning({ id: apartmentMembers.id, userId: apartmentMembers.userId });

    // Persona: the owner of apartment 3 let the tenant invite other residents
    const personaMember = insertedMembers.find(
      (m) => m.userId === residentPersonaId,
    );
    if (personaMember) {
      await tx.insert(memberPermissions).values({
        memberId: personaMember.id,
        permission: "members.invite",
      });
    }

    await tx.insert(buildingRoles).values([
      {
        buildingId,
        userId: roleUsers.chairman!,
        role: "chairman",
        assignedBy: adminId,
      },
      {
        buildingId,
        userId: roleUsers.board1!,
        role: "board_member",
        assignedBy: adminId,
      },
      {
        buildingId,
        userId: roleUsers.board2!,
        role: "board_member",
        assignedBy: adminId,
      },
      {
        buildingId,
        userId: accountantId,
        role: "accountant",
        assignedBy: adminId,
      },
    ]);

    const [staircase2] = await tx
      .select({ id: staircases.id })
      .from(staircases)
      .where(
        and(eq(staircases.buildingId, buildingId), eq(staircases.number, 2)),
      );
    const chairmanId = roleUsers.chairman!;
    await tx.insert(announcements).values([
      {
        buildingId,
        title: "Veenäidud kuu 28. kuupäevaks",
        body: "Palun sisestage külma ja sooja vee ning gaasi näidud **iga kuu 28. kuupäevaks**.\n\nPaberil vormi võib veel panna postkasti „VESI”.",
        isPinned: true,
        authorId: chairmanId,
        updatedBy: chairmanId,
        publishedAt: new Date("2026-09-01T09:00:00+03:00"),
      },
      {
        buildingId,
        staircaseId: staircase2!.id,
        title: "Keldri koristus",
        body: "2. trepikoja keldrikoridor koristatakse. Palun viige oma asjad koridorist ära.\n\n- jalgrattad\n- kastid\n- vana mööbel",
        authorId: chairmanId,
        updatedBy: chairmanId,
        publishedAt: new Date("2026-10-10T18:00:00+03:00"),
      },
      {
        buildingId,
        title: "Sooja vee katkestus",
        body: "Sooja vett ei ole 15. jaanuaril kella 9–15.",
        visibleUntil: "2025-01-15",
        authorId: chairmanId,
        updatedBy: chairmanId,
        publishedAt: new Date("2025-01-10T12:00:00+02:00"),
      },
    ]);

    await seedFaultReports(tx, buildingId, {
      chairmanId,
      ownerId: roleUsers.owner!,
      boardMemberId: roleUsers.board1!,
      residentId: residentPersonaId!,
      residentApartmentId: rows.find((a) => a.number === "3")!.id,
    });

    // Submitted in the app by the apartment's first person
    const submitters = new Map<string, string>();
    for (const m of members) {
      if (!submitters.has(m.apartmentId))
        submitters.set(m.apartmentId, m.userId);
    }
    await seedReadingHistory(tx, buildingId, submitters, chairmanId);

    return {
      buildingId,
      apartments: rows.length,
      vacant: VACANT.size,
      users: newUsers.length + 2,
      owners: members.filter((m) => m.relation === "owner").length,
      residents: members.filter((m) => m.relation === "resident").length,
    };
  });
}

/**
 * Fault reports without photos: one in progress in common areas (by the
 * owner persona), one new about the resident persona's apartment, one
 * resolved.
 */
async function seedFaultReports(
  tx: DbOrTx,
  buildingId: string,
  people: {
    chairmanId: string;
    ownerId: string;
    boardMemberId: string;
    residentId: string;
    residentApartmentId: string;
  },
) {
  const [light, , door] = await tx
    .insert(faultReports)
    .values([
      {
        buildingId,
        title: "Trepikojas ei põle tuli",
        description:
          "2. trepikojas 3. ja 4. korruse vahel ei põle lamp juba nädal aega.",
        category: "electrical",
        locationNote: "2. trepikoda, 3.–4. korrus",
        status: "in_progress",
        reporterId: people.ownerId,
        createdAt: new Date("2026-10-20T19:30:00+03:00"),
      },
      {
        buildingId,
        apartmentId: people.residentApartmentId,
        title: "Vannitoas tilgub toru",
        description: "Sooja vee toru ühenduskohast tilgub vett põrandale.",
        category: "plumbing",
        reporterId: people.residentId,
        createdAt: new Date("2026-11-02T08:15:00+02:00"),
      },
      {
        buildingId,
        title: "Välisuks ei sulgu",
        description:
          "1. trepikoja välisuks jääb lahti, sulgur ei tõmba ust kinni.",
        category: "other",
        status: "resolved",
        reporterId: people.boardMemberId,
        createdAt: new Date("2026-09-05T12:00:00+03:00"),
      },
    ])
    .returning({ id: faultReports.id });
  await tx.insert(faultReportComments).values([
    {
      reportId: light!.id,
      authorId: people.chairmanId,
      statusFrom: "new",
      statusTo: "in_progress",
      body: "Elektrik tuleb esmaspäeval.",
      createdAt: new Date("2026-10-21T10:00:00+03:00"),
    },
    {
      reportId: door!.id,
      authorId: people.chairmanId,
      statusFrom: "new",
      statusTo: "resolved",
      body: "Uksesulgur vahetatud.",
      createdAt: new Date("2026-09-12T16:00:00+03:00"),
    },
  ]);
}

/** Monthly usage ranges per meter type (m³). */
const USAGE: Record<string, [number, number]> = {
  cold_water: [3, 8],
  hot_water: [2, 5],
  gas: [4, 15],
};

/**
 * Readings of the two months before the current one, so the form shows
 * previous values: most apartments in the app (by `submitters`), some on
 * paper (typed in by the chairman). Vacant apartments have none. Values are deterministic;
 * the months follow the date the seed runs.
 */
async function seedReadingHistory(
  tx: DbOrTx,
  buildingId: string,
  submitters: Map<string, string>,
  chairmanId: string,
) {
  const rnd = createRandom(86);
  const current = periodOf(buildingToday());
  const periods = [shiftPeriod(current, -2), shiftPeriod(current, -1)];
  const rows = await tx
    .select({
      meterId: meters.id,
      type: meters.type,
      apartmentId: apartments.id,
      number: apartments.number,
      status: apartments.status,
    })
    .from(meters)
    .innerJoin(apartments, eq(apartments.id, meters.apartmentId))
    .where(eq(apartments.buildingId, buildingId))
    .orderBy(sql`${apartments.number}::int`, meters.type);

  const byApartment = new Map<string, typeof rows>();
  for (const r of rows) {
    if (r.status === "vacant") continue;
    byApartment.set(r.apartmentId, [
      ...(byApartment.get(r.apartmentId) ?? []),
      r,
    ]);
  }
  const round = (n: number) => Math.round(n * 1000) / 1000;
  for (const [apartmentId, apartmentMeters] of byApartment) {
    const onPaper = rnd.random() < 0.25;
    const submittedBy = onPaper
      ? chairmanId
      : (submitters.get(apartmentId) ?? chairmanId);
    let values = apartmentMeters.map(() => round(50 + rnd.random() * 400));
    for (const period of periods) {
      const [submission] = await tx
        .insert(readingSubmissions)
        .values({
          apartmentId,
          period,
          channel: onPaper ? "paper" : "app",
          readingDate: `${period}-${onPaper ? "25" : "20"}`,
          submittedBy,
          updatedBy: submittedBy,
        })
        .returning({ id: readingSubmissions.id });
      values = apartmentMeters.map((m, i) => {
        const [min, max] = USAGE[m.type] ?? [1, 5];
        return round(values[i]! + min + rnd.random() * (max - min));
      });
      await tx.insert(meterReadings).values(
        apartmentMeters.map((m, i) => ({
          submissionId: submission!.id,
          meterId: m.meterId,
          value: values[i]!,
        })),
      );
    }
  }
}
