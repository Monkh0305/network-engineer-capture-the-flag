# Supabase region migration: Sydney to Singapore

This runbook prepares the production move from the Supabase project shown in
the dashboard (`zcbhosbpfpvrnuazifnm`, `ap-southeast-2`, Sydney) to a new
project in Singapore (`ap-southeast-1`). Supabase does not support changing a
project's region in place. The current project remains the production source
until the final cutover is deliberately performed.

## Current application dependencies

- PostgreSQL stores application users, missions, progress, competition data,
  and other app records. The Netlify API connects through `DATABASE_URL`.
- Supabase Auth handles email/password and Google sign-in when
  `AUTH_PROVIDER=supabase`.
- The browser uses `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY` for the OAuth flow.
- The API uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the server.
- Packet Tracer uploads are stored on temporary Netlify function storage, not
  Supabase Storage, so they are not included in this database migration.

## Phase 1: create and configure the destination

In Supabase, create a new project in **Southeast Asia (Singapore)**, region
`ap-southeast-1`. Keep the Sydney project active. Record the new project ref,
database password, API URL, publishable key, service-role key, and connection
strings in a password manager. Do not put secrets in this repository, tickets,
or screenshots.

Before restoring data, configure the destination's extensions to match the
source. Review the source's Authentication settings, URL configuration,
Google provider, SMTP/email settings, and any custom Auth templates. Prepare
the same settings for the destination, using the production Netlify URL as its
Site URL and allowed callback URL. The Google OAuth client must allow the
destination Supabase callback URL shown in its Google provider settings.

## Phase 2: rehearse a complete copy

Use a maintenance window for the final copy. For a rehearsal, make a backup
from the Sydney database and restore it into the new Singapore project without
changing Netlify production variables.

On Windows, the repository includes `scripts/export-supabase-region.ps1` and
`scripts/import-supabase-singapore.ps1`. Run the export from PowerShell in the
repository root. It asks for the Sydney Session pooler URI with hidden input,
checks for `ap-southeast-2`, then writes `public-data.sql`, `auth-users.sql`,
and a non-secret manifest into a timestamped folder under `%TEMP%`. It omits
transient Auth sessions/tokens. Treat the SQL files as sensitive production
data; keep them local and do not commit them.

After reviewing the export, run the import script. It asks for the backup
folder and a hidden Singapore Session pooler URI, checks for
`ap-southeast-1`, and refuses to write unless the destination has no public
tables and no Auth users. It applies this repository's `supabase/schema.sql`,
then restores both data files in one transaction. If a restore step fails,
PostgreSQL rolls the transaction back. Sydney remains untouched. Users will
need to sign in again because the destination uses different signing keys.

These scripts use the installed PostgreSQL `pg_dump` and `psql` directly, so
Docker is not required for the migration. Supabase CLI's normal dump excludes
managed schemas such as `auth` and `storage`, so do not use that dump alone for
an account migration.

Supabase's CLI dump excludes managed schemas such as `auth` and `storage`.
Therefore, do not treat `supabase db dump` by itself as a complete account
migration. Supabase documents migrating Auth users with a full dashboard
backup or SQL export/import. Select a method that includes `auth` data and
validate it on the destination. With a manual CLI restore, follow Supabase's
current backup/restore guide for the public schema and data, and separately
include Auth data. Do not replace the destination's managed Auth schema with
the source schema. If the source uses Supabase Storage, migrate the actual
objects as well as bucket configuration; this app currently does not store its
Packet Tracer uploads there.

Keep temporary dump files outside the repository and restrict access to them:
they contain production user data and may contain password hashes. Do not
commit or share them. Never run a restore against the Sydney source.

At minimum, compare these between source and destination after restore:

- Row counts for all application tables, especially `users`, `missions`,
  mission tasks/variants/flags, progress, assessments, competition rooms and
  submissions, and activity logs.
- Auth user count and a controlled test account's email/password sign-in.
- Admin role and a controlled admin account's access.
- Foreign key consistency and the Netlify `/api/health` endpoint using destination
  credentials from a local, non-production environment.
- Google sign-in, email sign-in, password reset, and the allowed callback URL.

Expect existing Supabase access/refresh tokens to require sign-in again after
the move. Existing application session cookies also need to be recreated by
logging in. Do not copy production secrets into source control.

## Phase 3: final copy and cutover

1. Announce a short maintenance window and stop writes to the old production
   app (for example, temporarily put the site into maintenance mode).
2. Take a fresh final backup from Sydney and restore it to Singapore using the
   rehearsed procedure. This captures changes made since the rehearsal.
3. Re-run the row-count, integrity, and Auth checks against the final copy.
4. Update these Netlify production environment variables together:
   - `DATABASE_URL`: Singapore transaction-pooler URI (runtime uses the
     transaction pooler; use the exact port shown by the destination Connect
     panel).
   - `SUPABASE_URL`: Singapore project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: Singapore server-side key.
   - `VITE_SUPABASE_URL`: Singapore project URL.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: Singapore publishable key.
   - Keep `AUTH_PROVIDER=supabase`, `APP_ORIGINS`, and the same-site cookie
     setting unchanged unless the deployment topology changes.
5. Trigger a fresh Netlify production deploy so Vite rebuilds the browser bundle
   with the destination URL/key.
6. Verify `/api/health`, login, Google callback, dashboard, mission submission,
   competition, and admin access. Confirm Netlify logs show successful
   connections to the Singapore database.
7. Keep Sydney unchanged and available as rollback until the destination has
   been accepted. If checks fail, restore the old Netlify variables and redeploy
   before reopening writes. Do not delete or pause Sydney during the rollback
   window.

## Values needed to turn this plan into exact commands

- Singapore project ref and database password/connection strings.
- Confirmation of the source backup method available on the current plan.
- Confirmation whether source Storage buckets contain any data.
- A maintenance window for the final backup and Netlify cutover.

Never send database passwords, service-role keys, or OAuth client secrets in
chat. Enter them directly into the Supabase/Netlify dashboards or a local
secret manager when the migration is executed.

## References

- [Supabase regions](https://supabase.com/docs/guides/platform/regions)
- [Migrate between Supabase projects](https://supabase.com/docs/guides/platform/migrating-within-supabase)
- [Backup and restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Migrate Auth users between projects](https://supabase.com/kb/troubleshooting/migrating-auth-users-between-projects)
