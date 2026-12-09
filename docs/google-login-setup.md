# Google Login setup

The application code is ready for Google Login, but the OAuth provider must be configured before the button can work.

1. In Google Cloud Console, create an OAuth client with application type **Web application**.
2. Add `http://localhost:3000` and the production site origin to **Authorized JavaScript origins**.
3. Add the callback displayed in Supabase Authentication > Providers > Google to **Authorized redirect URIs**. It normally has this form: `https://<project-ref>.supabase.co/auth/v1/callback`.
4. In Supabase, open Authentication > Providers > Google, enable it, and enter the Google Client ID and Client Secret.
5. In Supabase, open Authentication > URL Configuration. Set the Site URL and allow these callback URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<production-domain>/auth/callback`
6. Configure the application's environment variables:

   ```env
   AUTH_PROVIDER=supabase
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<server-only-secret>
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
   ```

Never place the Google Client Secret or `SUPABASE_SERVICE_ROLE_KEY` in a `VITE_*` variable, browser code, or source control.
