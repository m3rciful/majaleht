# KÜ portal

Open-source, mobile-first web app for an Estonian apartment association (korteriühistu).
One installation serves one building.

> Status: early development.

Planned features: announcements, meter readings, fault reports with photos, documents.
Languages: English (default), Estonian, Russian.

## Run it for your building

Requirements: a server with Docker.

```bash
git clone <repo-url> ku-portal && cd ku-portal
cp .env.example .env     # fill in your building and SMTP settings
docker compose up -d
```

The app listens on port 3000. Put a reverse proxy with HTTPS in front of it (for example Caddy).

## Development

Open the folder in VS Code and choose **Reopen in Container** (needs the Dev Containers extension and Docker).
The container comes with Node 22, PostgreSQL 17 and Mailpit.
Claude Code in the container keeps its login and history in `~/.claude-devcontainer` on your computer, shared by all dev containers that use this setup.

```bash
npm run dev
```

- App: http://localhost:3000
- Test e-mails (Mailpit): http://localhost:8025

Stack: Next.js 16, HeroUI v3, Tailwind CSS v4, PostgreSQL.

## License

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
You may use, change and host it for any KÜ, also commercially. If you run a
modified version as a service for others, you must publish your changes under
the same license.
