# Backups

A backup is one file, `majaleht-backup-<date>-<time>.tar.gz`. A system administrator downloads it on the **System** page.
It contains:

- `manifest.json`: version of Majaleht and of the database schema, time of the backup;
- `database.dump`: the database (`pg_dump`, custom format). Sign-in sessions and pending sign-in links are left out: after a restore everyone signs in again;
- `storage/`: uploaded documents and photos.

The file holds the residents' personal data. Keep it where only the board can reach it (encrypted disk, the association's own cloud storage) and delete old copies.

Passwords of the building's accounts at outside services (Äriregister) are encrypted with `BETTER_AUTH_SECRET`. Restored on a server with another secret, they cannot be read: enter them again on the building's Äriregister page.

## Restore on the server

Restore with the same or a newer version of Majaleht than the backup; newer migrations run when the app starts. This **replaces** the database and the files of the installation.

```bash
cd majaleht                     # the folder with compose.yaml
mkdir restore && tar -xzf majaleht-backup-….tar.gz -C restore
docker compose stop app

# Database: empty it, then load the dump
docker compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --exit-on-error' < restore/database.dump

# Files: replace the contents of the files volume
docker compose run --rm --no-deps -v "$PWD/restore/storage:/restore:ro" --entrypoint sh app \
  -c 'rm -rf /app/storage/* && cp -a /restore/. /app/storage/'

docker compose start app
rm -rf restore
```

## A copy of live data for development

In the dev container, load a downloaded backup into the local database:

```bash
npm run backup:restore -- ~/Downloads/majaleht-backup-….tar.gz
```

It **replaces** the dev database and the files in `STORAGE_DIR`, applies newer migrations and then replaces names, e-mail addresses and phones (`Person 12`, `person-12@example.test`), removes the Äriregister accounts and all sign-ins. Free text (fault reports, comments) and uploaded files stay as they are. At the end it prints addresses to sign in with (one per role); their sign-in links arrive in Mailpit.

The seed logins are gone after this; `npm run db:reset` brings the seed back. The browser tests (`npm run test:e2e`) need the seed.

With `--keep-personal-data` the real names and addresses stay. Use it only if you really need them, and reset the database afterwards.

It refuses to run with `NODE_ENV=production` and on any database host but the dev container's (`db`, `localhost`). The backup's schema must be known to the checkout: if the backup is newer, `git pull` first.
