# Majaleht

Open-source, mobile-first web app for an Estonian apartment association (korteriühistu).
One installation can serve several buildings.

> Status: early development. Not used by real residents yet.

## What works

Stages: **Ready to try**: built and covered by automated tests, you can try it with the seed data. **Pilot**: used in the pilot building. **In progress**: being built now. **Planned**: not started.

| Feature                                                                                            | Stage        |
| -------------------------------------------------------------------------------------------------- | ------------ |
| First run: create the system administrator                                                         | Ready to try |
| Sign-in with an e-mail link                                                                        | Ready to try |
| Languages: English, Estonian, Russian                                                              | Ready to try |
| Light and dark theme, or as on the phone                                                           | Ready to try |
| Building wizard: staircases, floors and apartments, optional lookup in Estonian registries         | Ready to try |
| Roles and invitations: chairman, board, accountant, owners, residents                              | Ready to try |
| Building management: apartments, areas and shares (also import from Excel/CSV), rules              | Ready to try |
| Apartment page for owners: residents and their permissions                                         | Ready to try |
| Announcements for the whole building or one staircase                                              | Ready to try |
| Meter readings: submit on the phone, overview for the board, paper forms, CSV export               | Ready to try |
| Documents: statutes, house rules, minutes with earlier versions; for everyone, owners or the board | Ready to try |
| Own document categories for each building, link to the statutes in the rules                       | Ready to try |
| Fault reports with photos: report, follow the status, comment; the board handles them              | Ready to try |
| System page for the administrator: all buildings, version and licence                              | Ready to try |
| Äriregister: the association's account, compare and update its name and registry code              | Ready to try |
| Backup download for the administrator; a copy of live data without personal data for development   | Ready to try |
| E-mails about new announcements and fault reports; each kind can be turned off in the profile      | Ready to try |
| Reminder before the meter reading deadline                                                         | Planned      |
| Install as an app on the phone (PWA) and push notifications                                        | Planned      |

Detailed plan (in Russian): [docs/roadmap.md](docs/roadmap.md).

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

Backups and restore: [docs/backup.md](docs/backup.md).

## Development

Open the folder in VS Code and choose **Reopen in Container** (needs the Dev Containers extension and Docker), then:

```bash
npm run db:seed   # once: pilot building with fictional people
npm run dev       # http://localhost:3000
```

Commands, VS Code tasks, local addresses and test logins: [docs/development.md](docs/development.md).

## License

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
You may use, change and host it for any KÜ, also commercially. If you run a
modified version as a service for others, you must publish your changes under
the same license.
