# PostgreSQL and authentication setup

## Local server with PostgreSQL

Requirements: Node.js 22.13+ and Docker Compose.

1. Copy `.env.example` to `.env`.
2. Start the local database: `docker compose up -d postgres`.
3. Install dependencies and run the app: `npm install`, then `npm run dev`.

The default local `DATABASE_URL` connects the Express API to PostgreSQL on port
5432. Local email/password sign-in uses the app's built-in auth (`AUTH_PROVIDER=local`).
Google sign-in is provided by Supabase Auth, so to use it locally, set
`AUTH_PROVIDER=supabase` and fill in the Supabase URL, service role key, and
publishable key in `.env`; configure `http://localhost:3000/auth/callback` as
an allowed redirect URL in Supabase.

On a fresh Docker volume, `supabase/schema.sql` creates the schema. The
server also applies that idempotent schema when it connects. The bundled seed
missions are imported by the server on first initialization. To reset local
development data, run `docker compose down -v` and start PostgreSQL again; this
deletes the local database volume.

To use SQLite instead, leave `DATABASE_URL` empty. This preserves the legacy
`network_ctf.db` workflow.

## Supabase cloud

1. Create a Supabase project and run `supabase/schema.sql` in its SQL Editor.
   The Express server can also apply it on first database connection.
2. Set `DATABASE_URL` to the project's PostgreSQL connection string. For
   serverless hosts, use the Supabase transaction pooler connection string.
3. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; set
   `AUTH_PROVIDER=supabase`.
4. In Supabase Authentication, enable Email and Google providers. For Google,
   configure the Google OAuth client and add the deployed app URL plus
   `http://localhost:3000/auth/callback` to the allowed redirect URLs. Set the
   site URL to the deployed app URL for production.
5. Add the production frontend origin to `APP_ORIGINS`. Set
   `CROSS_SITE_COOKIES=true` only when the frontend and API are hosted on
   different sites, and use HTTPS in production.

The browser exchanges the Google OAuth session for an application session at
`POST /api/auth/oauth/supabase`. The server verifies the access token with
Supabase and issues an HTTP-only, seven-day session cookie. Email/password
registration and sign-in use Supabase Auth when `AUTH_PROVIDER=supabase`.
Passwords are never used as session tokens. API admin routes check the role
from the database on each request.

## Deploy on Netlify

The repository already has `netlify.toml` and a Netlify Function that routes
`/api/*` to the Express API.

1. Push this project to GitHub, then in Netlify choose **Add new site → Import
   an existing project** and select the repository. Netlify reads the build
   command (`npm run build`), publish directory (`dist`), and Functions folder
   (`netlify/functions`) from `netlify.toml`.
2. In **Site configuration → Environment variables**, add:

   - `DATABASE_URL`: Supabase PostgreSQL transaction pooler URI (port 6543).
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: Functions runtime only.
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`: available during
     the build because Vite embeds them in the browser bundle.
   - `AUTH_PROVIDER`: `supabase`.
   - `APP_ORIGINS`: the deployed Netlify origin, for example
     `https://your-site.netlify.app`.
   - `NODE_ENV`: `production`.
   - `GEMINI_API_KEY`: optional, if the AI tutor is needed.

   `AUTH_PROVIDER` is a non-secret mode setting. The Netlify config excludes
   only this key from secret-value scanning so the documented provider value
   does not trigger a false positive; keep database and service-role values
   marked as secrets.

   Do not set `VITE_API_URL` when the frontend and API use the same Netlify
   domain. Leave `CROSS_SITE_COOKIES=false` in this same-domain setup.
3. In Supabase **Authentication → URL Configuration**, set the Site URL to the
   deployed Netlify URL and add `https://your-site.netlify.app/auth/callback`
   under Redirect URLs. In **Authentication → Providers → Google**, enable
   Google and configure its OAuth client. The Google OAuth redirect URI is the
   Supabase callback shown on that provider settings page; the Netlify callback
   is the allowed return URL configured above.
4. Deploy the site. After any environment variable or redirect URL change,
   trigger a new deploy. Check `https://your-site.netlify.app/api/health` for the
   API/database status.

Netlify Functions use temporary storage. Packet Tracer uploads currently saved
by the admin API may disappear when a function instance is recycled; use
Supabase Storage for durable production uploads.

## Roles and data model

Roles are `user` and `admin`; new accounts are always `user`. Promote the first
administrator using a trusted PostgreSQL connection after account creation:

```sql
UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';
```

Never allow public registration to choose a role. Keep the Supabase service
role key server-side only. The Supabase schema enables row-level security with
no browser data policies: the frontend accesses app data through the Express
API, while the server connects directly to PostgreSQL.

The core entities are `users`, `missions`, `variants`, `flags`, and `logs`.
`logs` is a compatibility view over the existing `activity_logs` audit table.
Flag values are stored as SHA-256 hashes (`variants.flag_hash` and
`flags.submitted_flag_hash`); never return the expected hash from public API
responses. Mission JSON fields stay compatible with the existing app. The
schema also retains progress, learning, assessment, and competition tables.
