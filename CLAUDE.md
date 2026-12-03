@AGENTS.md

# Majaleht

Majaleht (Estonian: "house newsletter"), github.com/m3rciful/majaleht. Open-source web app for an Estonian apartment association (korteriühistu, KÜ).
Anyone can clone the repo, fill in `.env` and run it for their own KÜ.
Pilot building: 65 apartments, 5 staircases (`npm run db:seed`).
One installation supports multiple buildings (decision Р1): building → staircases → apartments; every query is scoped by `building_id`.
Everything that depends on a KÜ's statutes or house rules is per-building configuration (`building_rules`), never hard-coded. Buildings are created by a wizard that generates staircases and apartments.

## Priorities

- Mobile first (most users open it on a phone); desktop must also work. Planned as a PWA.
- UI languages: English (default), Estonian, Russian.
- Personal data of residents → GDPR: minimal data, hosting in the EU.

## Stack

- Next.js 16 (App Router, TypeScript, `src/`), output `standalone`
- HeroUI v3 (`@heroui/react`, `@heroui/styles`) on Tailwind CSS v4 — no Provider needed; compound API (`Card.Header`, …); buttons use `onPress`
- PostgreSQL 17, Drizzle ORM (`postgres` driver, `casing: snake_case`): schema in `src/db/schema/`, SQL migrations in `drizzle/`
- Auth: Better Auth with e-mail login links (magic link); Smart-ID/Mobile-ID later

## MVP modules

Announcements (teated), meter readings (näidud), fault reports with photo (rikketeated), documents (dokumendid).
Roles: system admin → chairman (one per building) → board members (same rights, but cannot manage the board) → owners (several possible; one voting representative per apartment, KrtS § 22(1); owners delegate permissions) → resident. Details in `docs/data-model.md`.

## Dev environment

- Dev container: `.devcontainer/` (app + Postgres + Mailpit), workspace at `/workspaces/majaleht`, user `node`. The app image is `.devcontainer/Dockerfile` (psql 17, Chromium libraries), built by `initializeCommand` on the host. Inside it: `npm run dev` → http://localhost:3000, test e-mails → http://localhost:8025
- `DATABASE_URL`, `SMTP_URL`, `APP_URL`, `TEST_DATABASE_URL` (db `ku_test`), `MAILPIT_URL` are set by the dev compose file
- Time zone is `Europe/Tallinn` (app and db, `TZ`); store timestamps as `timestamptz`, compute deadlines in the building's local time
- SQL log in dev: every statement is logged by the db container (view from the host: `docker compose -p majaleht-dev logs -f db`); `psql`/`pg_dump` are v17, connect with `psql "$DATABASE_URL"`
- Database: `npm run db:generate` (migration from schema changes, review the SQL), `db:migrate`, `db:seed` (pilot building, fictional people, fixed logins in `SEED_LOGINS`, `src/db/seed/pilot.ts`), `db:reset` (wipes the dev db, migrates, seeds), `db:studio` (port 4983). The app applies migrations on start (`src/instrumentation.ts`)
- Data functions take `db: DbOrTx` as the first argument (`src/db/client.ts`); the app uses `getDb()`. Building structure: `generateBuildingLayout` (`src/lib/building/layout.ts`) → `createBuildingWithStructure` (`src/server/buildings.ts`)
- i18n: next-intl with the `src/app/[locale]` root segment and `next/root-params` (`src/i18n/request.ts`); URLs are `/en/…`, `/et/…`, `/ru/…`, `src/proxy.ts` redirects `/` by the `NEXT_LOCALE` cookie or Accept-Language. Server: `getTranslations`, client/server components: `useTranslations`; links: `Link` from `@/i18n/navigation`. Route handlers and server actions have no root params: pass the locale explicitly. Keys are typed from `messages/en.json` (`src/global.ts`). UI tests: `renderWithIntl` (`src/test/intl.tsx`)
- App shell (`src/app/[locale]/layout.tsx`, `src/components/shell/`): bottom tab bar on phones, sidebar from `md`, header with the current building (switcher if the user has several). Per-user data (`getCurrentContext()` in `src/server/current-building.ts`: user, buildings with roles, current building from the `majaleht_building` cookie) is read inside `<Suspense>`; the rest is prerendered (cacheComponents)
- Auth: `src/server/auth.ts` (`getAuth()`, created lazily; tables `sessions`/`accounts`/`verifications`, cookie prefix `majaleht`), routes `/api/auth/*`. Registration is closed: links are e-mailed only to existing active users (`findLoginRecipient`), the form answers the same for unknown addresses. `getCurrentUser()` (`src/server/session.ts`) reads the session; `src/proxy.ts` sends visitors without a session cookie to `/{locale}/login` (public paths: `PUBLIC_PATHS`). Pages for signed-in users are in `src/app/[locale]/(app)/` (app shell), sign-in in `(auth)/`. Env: `BETTER_AUTH_SECRET`, `APP_URL`, `SMTP_URL`, `MAIL_FROM`
- First run: `/[locale]/setup?token=<SETUP_TOKEN>` creates the system admin (`src/server/setup.ts`), only while none exists; then it is closed for good. The seeded dev db already has an admin
- Permissions: one check `can(access, action, apartmentId?)` (`src/lib/permissions.ts`, tested row by row against the table in `docs/data-model.md`); load access with `getBuildingAccess` and guard server actions with `requirePermission(buildingId, action, apartmentId?)` (`src/server/access.ts`). Change the table in the docs and the test first. System admins see every building (`getUserBuildings(…, { allBuildings })`) but get only admin actions there, no content rights
- Invitations (`src/server/invitations.ts`, actions in `src/server/actions/invitations.ts`): the link `/[locale]/invite/<token>` (public, valid 14 days, only the SHA-256 hash is stored). Permission per target via `invitationPermission` / `canInvite` (`src/lib/invitations.ts`) → `requirePermission`; revoking needs the same permission. Page `/[locale]/invitations` (linked from the profile): the form offers only `inviteOptions(access, apartments)` (`getInviteOptions` in `src/server/invite-options.ts`), plus the pending invitations of the current building with cancel. Accepting creates or reactivates the user, adds the role or membership (a new chairman replaces the old one; the first owner becomes the representative) and e-mails a sign-in link. e2e can create an invitation directly: `inviteResidentToPilot` (`e2e/helpers/db.ts`)
- System page: `/[locale]/admin` (system admins only, linked from the profile): all buildings, link to the wizard, "About" (version and commit from `env` in `next.config.ts`, `GIT_COMMIT` build arg in Docker; `src/lib/about.ts`). Settings are split personal (profile) / building (`/building`) / system (`/admin`), plan in `docs/roadmap.md`
- E-mail notifications: `src/server/notifications/` (`recipients.ts` picks active users who did not turn the kind off, `send.ts` loads the event and sends in the recipient's locale; templates in `src/lib/email/notifications.ts`, texts under `Email.*`). Actions call them in `after()` (announcement created, fault created, fault status or note). SMTP is pooled (`src/server/mail.ts`). Settings: `notification_preferences`, profile block `#notifications`. e2e: seed addresses get e-mails from parallel tests, so `waitForEmail(to, { subject })` with the unique title; the recipient's language varies, check content, not translated text
- Backups (`docs/backup.md`): `src/server/backup/` (`createBackup`: `pg_dump` + tar streamed by `/api/admin/backup`, system admins; `restoreBackup` + `anonymizePersonalData` for `npm run backup:restore`, local databases only). Needs `pg_dump` 17 (dev image, production image, CI check job); the CI e2e runners have no pg 17, so e2e does not download a backup: `src/server/backup/backup.db.test.ts` covers it with two temporary databases
- Building wizard: `/[locale]/admin/buildings/new` (system admins only: `getSystemAdmin`/`requireSystemAdmin` in `src/server/authz.ts`; 404 for others). Input schema and preview in `src/lib/building/wizard.ts`, creation in `createBuildingFromWizard` (`src/server/buildings.ts`). Building management for the board (`building.manage`): `/[locale]/building` lists apartments by staircase, `/[locale]/building/apartments/<id>` edits one (`apartmentEditSchema` in `src/lib/building/apartment.ts` parses typed values, decimals with a comma too; data in `src/server/apartments.ts`). Pages check access with `getUserWithPermission` (404 otherwise), actions with `requirePermission`. People of an apartment (same card): make another owner the voting representative (`setVotingRepresentative`), take someone off the apartment (`endMembership`: sets `valid_to`, never deletes), invite with the apartment preselected (`InviteForm` from `src/components/invitations/`). Board and accountant: `/[locale]/building/board` (`src/server/board.ts`), removal needs the permission to invite to that role (`canRemoveRole`); the chairman is only replaced. Import of rooms/areas/shares: `/[locale]/building/import` (parsing and header aliases in `src/lib/building/import.ts`, file reading with `read-excel-file` and preview/apply in `src/server/apartment-import.ts`; the apply action reads the file again). Test file `e2e/fixtures/apartments.xlsx`. Äriregister account of the KÜ: `/[locale]/building/registry` (`building_credentials`, data in `src/server/building-credentials.ts`, password encrypted by `src/server/secrets.ts` with a key from `BETTER_AUTH_SECRET`, never sent to the browser; actions in `src/server/actions/building-credentials.ts` check it with `searchWithRikAccount` first; the registry stub refuses the password "wrong"). Same page: compare the KÜ with Äriregister and take over name and code (`compareKu` in `src/lib/building/ku-registry.ts`, actions in `src/server/actions/ku-registry.ts`; the apply action asks Äriregister again by code). The stub answers code 80000000 (the pilot, which e2e helpers find by that code: never change it in tests) with another name; e2e restores it (`getPilotKuName` / `setPilotKuName`). `expectNoA11yViolations` waits for the `<title>` (streamed metadata after `refresh()`). Building rules page: `/[locale]/building/rules` (`rulesEditSchema` / `applyRulesEdit` in `src/lib/building/rules.ts`, `src/server/building-rules.ts`); e2e saves the pilot rules only in the desktop project and restores them (`getPilotRules` / `setPilotRules`). Apartment page for its people: `/[locale]/apartment/<id>` (linked from the profile; members of the apartment and the board, 404 otherwise). Who may give which permission: `grantablePermissions` (`src/lib/permissions.ts`); who may manage a member and the merge of permissions: `canManageMember` / `nextMemberPermissions` (`src/lib/members.ts`); actions in `src/server/actions/apartment-members.ts`. Message keys cannot contain "." (next-intl nesting; a test checks): permission names are under `Permissions` with `permissionKey(p)` ("readings.submit" → "readings_submit"). Disabled HeroUI checkboxes fail axe contrast: list fixed values as text instead. Confirmations: `ConfirmButton` (`src/components/confirm-button.tsx`, controlled `AlertDialog`; no `slot="close"` on the confirm button, it breaks on touch). Buttons that disappear after their action use `isDisabled`, not `isPending` (React Aria's pending announcement would point at a removed element, axe fails)
- Documents (`/[locale]/documents`): data in `src/server/documents.ts`, forms, categories, visibility (`readableVisibilities`) and file type detection in `src/lib/documents.ts`, actions in `src/server/actions/documents.ts` (uploads as `FormData`). Files on disk via `src/server/storage.ts` (`STORAGE_DIR`, random keys; the file is written first, removed again if the db insert fails). The file route `documents/[id]/file` checks access itself. Uploads up to 15 MB: `serverActions.bodySizeLimit` and `proxyClientMaxBodySize` in `next.config.ts`. e2e: `addPilotDocument` / `deleteDocumentsByTitle` (`e2e/helpers/db.ts`), fixture `e2e/fixtures/document.pdf`
- Sign in locally: open http://localhost:3000/en/login with a seed address (`chairman@example.test`, …), then the link in Mailpit (http://localhost:8025)
- `next build` runs without a database (CI and the Docker image have no `DATABASE_URL`): never touch the db before a dynamic API or outside a request. Check a build locally with `env -u DATABASE_URL npm run build`
- HeroUI's light accent and its hover are darkened in `src/app/globals.css` for WCAG contrast of primary buttons. The light `--danger` is darkened too (invalid field labels and errors). Small accent-colored text fails WCAG contrast: use accent for icons/indicators, `foreground`/`muted` for text (axe in e2e catches it)
- Uploaded files in dev: `STORAGE_DIR=/workspaces/majaleht/storage` (named volume, git-ignored)
- `npm run check` = lint + format check (Prettier) + typecheck + Vitest + knip (unused files/exports/deps); run it before calling a change done. `npm run format` fixes formatting
- Vitest projects by file name: `*.test.ts` → `unit` (Node), `*.test.tsx` → `ui` (jsdom, Testing Library + jest-dom, setup in `src/test/setup-ui.ts`). `*.db.test.ts` → `db` (real `ku_test`, migrated once per run; use `dbTest` from `src/test/db.ts`: every test gets a rolled-back `tx`; `expectConstraintError`, factories in `src/test/factories.ts`). `npm run test:coverage` → `coverage/index.html`
- Never delete `.next/dev` (or its `types`) while `next dev` runs. Stop `next dev` with Ctrl+C / SIGINT, not SIGKILL. A hard kill, and apparently a `next build` between two dev runs, can leave Turbopack's cache in `.next/dev` broken: every page then reloads endlessly ("HMR hash mismatch" in the browser, e2e setup times out on `networkidle`). To fix: stop `next dev`, delete `.next/dev`, start again
- `npm run typecheck` runs `next typegen` first: global route types (`PageProps`, `LayoutProps`, `RouteContext`) live in `.next/types`, which a fresh clone or CI does not have
- TypeScript is strict with `noUncheckedIndexedAccess`: `arr[0]` is `T | undefined`, check it
- Claude hooks (`.claude/hooks/`): every edited file is run through Prettier + `eslint --fix`, remaining lint errors come back right away; any access to `.env*` (except `.env.example`), the `gh` login and the Claude login (`~/.claude/.credentials.json`, shared by all dev containers) is blocked, also in Bash
- `npm run test:e2e` = Playwright (`e2e/`), projects mobile / iphone / desktop, Chromium only; reuses a running `npm run dev`. Every page test also calls `expectNoA11yViolations(page)` (`e2e/helpers/a11y.ts`, axe, WCAG 2.1 AA). `npm run test:e2e:ui` = Playwright UI in the browser (port 8081), `test:e2e:report` = last HTML report (port 9323)
- VS Code tasks for all of these: `.vscode/tasks.json` (cheat sheet in `docs/development.md`)
- Registries (docs/roadmap.md Р4): parsing in `src/lib/registry/` (In-ADS, Ehitisregister, Äriregister XML API; fixtures are real responses), requests in `src/server/registry.ts`, wizard draft in `src/lib/building/registry-draft.ts`, actions in `src/server/actions/registry.ts`. Optional `RIK_API_USER` / `RIK_API_PASSWORD` (without them the free Äriregister search is used). Tests never call the real registries: e2e sets `REGISTRY_STUB_COOKIE` and the dev server then asks `e2e/registry-stub.ts` (port 4010, started by Playwright); the cookie is ignored outside development
- e2e sessions: `e2e/auth.setup.ts` signs in once per role (chairman, owner, resident) through Mailpit and saves `e2e/.auth/<role>.json`; tests run as the chairman by default, choose another with `test.use({ storageState: storageStateFor("owner") })` or none with `{ cookies: [], origins: [] }`. Needs the seed (CI seeds `ku_test` before e2e)
- E-mails in tests: `e2e/helpers/mailpit.ts` (`uniqueEmail`, `waitForEmail`, `extractLink`, `expectNoEmail`, `deleteEmailsTo`) and `e2e/helpers/auth.ts` (`signIn`, `requestLoginLink`). Tests run in parallel against one Mailpit: one address per test or per project, never clear the whole mailbox
- `.mcp.json` → `next-devtools-mcp`: runtime errors, logs, routes and route compilation from the dev server (`/_next/mcp`)
- Claude settings: `~/.claude` in the container is the host folder `~/.claude-devcontainer`, shared by all dev containers (login, model, plugins, history; `CLAUDE_CONFIG_DIR`). Project-wide Claude settings go in `.claude/settings.json` (committed); personal ones in `.claude/settings.local.json` (git-ignored)
- GitHub CLI `gh` is in the dev image; login once with `gh auth login` (kept in the `gh-config` volume). Claude may read PRs, checks and CI logs (`gh pr view/checks`, `gh run view --log-failed`) without asking; creating, merging, closing or commenting always asks the user. `git push` of a branch asks too; pushing to `main` and force pushes are denied (changes go through PRs). The token (`~/.config/gh`, `gh auth token`) is blocked by the secret-guard hook
- CI: `.github/workflows/ci.yml` on PRs only (not again on `main` after the merge; PRs that change only docs/`*.md`/`.vscode`/`.devcontainer` skip it; "Run workflow" starts it by hand) — `check` + `build`, e2e with Postgres 17 and Mailpit services, split into 3 shards that run at the same time (`--shard`, each with its own database; report uploaded per shard on failure). `.github/workflows/docker.yml` builds the production image only when `Dockerfile`, `.dockerignore`, `compose.yaml`, `package*.json` or `next.config.ts` change, or by hand. Reason: keep CI runs short (the repository is public, Actions minutes are free)
- Production: root `Dockerfile` + `compose.yaml`, config in `.env` (see `.env.example`)

## Docs

- `docs/roadmap.md` — phases and next steps (keep checkboxes up to date)
- `docs/data-model.md` — data model and permissions; update it when the schema changes
- `docs/development.md` — commands, VS Code tasks, local addresses, test logins (moved out of the README to keep it short); update it when a command, task, port or seed login changes

### Keep the README status up to date

The table "What works" in `README.md` (right under "Status: early development.") tells visitors, in plain English, what they can already use. Keep it in the same change (same PR) as the feature, not later.

When to update it:

- a user-visible feature is finished (also a smaller part, e.g. "reminder before the deadline");
- work on a planned feature starts (Planned → In progress) or it is dropped;
- the board starts using a feature in the pilot building (→ Pilot). Only when the user says so: Claude cannot know it from the code.

How:

1. One row per feature that a resident or the board would recognize. Describe what a person can do, not how it is built: no file names, routes, table names or library names. Keep rows short; details belong in `docs/roadmap.md`.
2. Use only these stages (they are explained above the table):
   - **Ready to try**: built, covered by tests (`npm run check` and e2e pass), can be tried with the seed data;
   - **Pilot**: used by real people in the pilot building;
   - **In progress**: work started, not finished;
   - **Planned**: not started yet.
3. Order: finished rows first, then In progress, then Planned. If only part of a feature is done, write the done part as one row and the missing part as its own row (e.g. "Meter readings" Ready to try + "Reminder before the meter reading deadline" Planned).
4. The table must agree with the checkboxes in `docs/roadmap.md`: tick the roadmap box and change the README row together.
5. Do not add instructions, commands or long explanations to the README. Setup for a building stays in "Run it for your building"; everything for developers goes to `docs/development.md` (README only links to it). If a README section grows past a screen, move it to `docs/` and leave a one-line link.
6. Run `npm run format` afterwards (Prettier aligns the table).

## Conventions

- Building-specific settings come from env/config, never hard-coded.
- UI texts live in `messages/{en,et,ru}.json`, never hard-coded in components. Add a key to all three files (en is the reference; `src/i18n/messages.test.ts` checks keys and ICU arguments).
