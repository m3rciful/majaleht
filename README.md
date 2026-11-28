# Majaleht

Open-source, mobile-first web app for an Estonian apartment association (korteriühistu).
One installation can serve several buildings.

> Status: early development.

Planned features: announcements, meter readings, fault reports with photos, documents.
Languages: English (default), Estonian, Russian.

## Run it for your building

Requirements: a server with Docker.

```bash
git clone https://github.com/m3rciful/majaleht.git && cd majaleht
cp .env.example .env     # fill in APP_URL, secrets and SMTP settings
docker compose up -d
```

The app listens on port 3000. Put a reverse proxy with HTTPS in front of it (for example Caddy).
The database schema is created on start.

First run: open `https://<your domain>/setup?token=<SETUP_TOKEN>` and create the system administrator.
They get a sign-in link by e-mail, then add the building in the app. The setup page closes after that.

## Development

Open the folder in VS Code and choose **Reopen in Container** (needs the Dev Containers extension and Docker).
The container comes with Node 22, PostgreSQL 17 and Mailpit.
Claude Code in the container keeps its login and history in `~/.claude-devcontainer` on your computer, shared by all dev containers that use this setup.

```bash
npm run db:seed   # once: pilot building with fictional people
npm run dev       # or Ctrl+Shift+B in VS Code
```

Stack: Next.js 16, HeroUI v3, Tailwind CSS v4, PostgreSQL 17, Drizzle ORM, next-intl.

### VS Code tasks

`Ctrl+Shift+P` → **Tasks: Run Task** lists everything below with a short description (`.vscode/tasks.json`).
**Run and Debug** (`Ctrl+Shift+D`) has debuggers for the server, the browser and the current Vitest file.

### Commands

| What                                    | Command                   | VS Code task                  |
| --------------------------------------- | ------------------------- | ----------------------------- |
| Start the app                           | `npm run dev`             | Dev: start app (Ctrl+Shift+B) |
| All checks, run before a PR             | `npm run check`           | Check: all                    |
| Fix formatting                          | `npm run format`          | Check: format all files       |
| Unit, UI and database tests, watch mode | `npm run test:watch`      | Test: unit + ui + db (watch)  |
| Test coverage → `coverage/index.html`   | `npm run test:coverage`   | Test: coverage                |
| Browser tests (mobile, iPhone, desktop) | `npm run test:e2e`        | Test: e2e                     |
| Browser tests, interactive              | `npm run test:e2e:ui`     | Test: e2e UI (in browser)     |
| Report of the last browser test run     | `npm run test:e2e:report` | Test: e2e last report         |
| Apply database migrations               | `npm run db:migrate`      | DB: migrate                   |
| New migration after a schema change     | `npm run db:generate`     | DB: generate migration        |
| Pilot building with fictional people    | `npm run db:seed`         | DB: seed pilot building       |
| Wipe the dev database and seed again    | `npm run db:reset`        | DB: reset (DELETES dev data)  |
| Browse the database                     | `npm run db:studio`       | DB: studio                    |
| SQL shell                               | `psql "$DATABASE_URL"`    | DB: psql shell                |
| Production build                        | `npm run build`           | Build: production             |

### Addresses

| What                   | URL                          |
| ---------------------- | ---------------------------- |
| App                    | http://localhost:3000        |
| Test e-mails (Mailpit) | http://localhost:8025        |
| Drizzle Studio         | https://local.drizzle.studio |
| Playwright UI          | http://localhost:8081        |
| Playwright report      | http://localhost:9323        |

### Sign in locally

Open http://localhost:3000/en/login, enter one of the seed addresses below, then open the sign-in link from Mailpit (http://localhost:8025).
The addresses exist after `npm run db:seed` (or `db:reset`); they are defined in `SEED_LOGINS` (`src/db/seed/pilot.ts`).

| Role                              | E-mail                                       |
| --------------------------------- | -------------------------------------------- |
| System admin                      | `admin@example.test`                         |
| Chairman                          | `chairman@example.test`                      |
| Board members                     | `board1@example.test`, `board2@example.test` |
| Accountant                        | `accountant@example.test`                    |
| Owner (only owner of apartment 2) | `owner@example.test`                         |
| Resident (tenant in apartment 3)  | `resident@example.test`                      |

## License

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
You may use, change and host it for any KÜ, also commercially. If you run a
modified version as a service for others, you must publish your changes under
the same license.
