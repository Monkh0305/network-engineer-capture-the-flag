import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

let adminClient: SupabaseClient | undefined;
let authClient: SupabaseClient | undefined;

function configuration() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return { url, serviceRoleKey, publishableKey };
}

export function usesSupabaseAuth(): boolean {
  const { url, serviceRoleKey, publishableKey } = configuration();
  return process.env.AUTH_PROVIDER === 'supabase' && Boolean(url && serviceRoleKey && publishableKey);
}

export function getSupabaseAdmin(): SupabaseClient {
  const { url, serviceRoleKey } = configuration();
  if (!url || !serviceRoleKey) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  adminClient ??= createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return adminClient;
}

function getSupabaseAuthClient(): SupabaseClient {
  const { url, publishableKey } = configuration();
  if (!url || !publishableKey) throw new Error('SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required');
  authClient ??= createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return authClient;
}

export async function createSupabaseUser(email: string, password: string, username: string): Promise<User> {
  const { data, error } = await getSupabaseAdmin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error || !data.user) throw new Error(error?.message || 'Supabase Auth did not return a user');
  return data.user;
}

export async function verifySupabasePassword(email: string, password: string): Promise<User> {
  const { data, error } = await getSupabaseAuthClient().auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error(error?.message || 'Invalid Supabase credentials');
  await getSupabaseAuthClient().auth.signOut();
  return data.user;
}

/** Validates a browser access token before issuing the app's session cookie. */
export async function getSupabaseUserFromAccessToken(accessToken: string): Promise<User> {
  const { data, error } = await getSupabaseAdmin().auth.getUser(accessToken);
  if (error || !data.user) throw new Error(error?.message || 'Invalid Supabase access token');
  return data.user;
}

/** Asks Supabase Auth to email a password recovery link that returns to redirectTo. */
export async function sendSupabasePasswordResetEmail(email: string, redirectTo: string): Promise<void> {
  const { error } = await getSupabaseAuthClient().auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw new Error(error.message);
}

/** Sets a new password in Supabase Auth; Supabase stores only its own hash. */
export async function setSupabaseUserPassword(userId: string, password: string): Promise<void> {
  const { error } = await getSupabaseAdmin().auth.admin.updateUserById(userId, { password });
  if (error) throw new Error(error.message);
}

/**
 * True when an access token was issued by a recovery (reset password) link.
 * Call only after getSupabaseUserFromAccessToken has verified the token.
 */
export function isSupabaseRecoveryToken(accessToken: string): boolean {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1] || '', 'base64url').toString('utf8'));
    return Array.isArray(payload.amr) && payload.amr.some((entry: any) => entry?.method === 'recovery');
  } catch {
    return false;
  }
}

/** Revokes the recovery session after it has been used. */
export async function signOutSupabaseSession(accessToken: string): Promise<void> {
  const { error } = await getSupabaseAdmin().auth.admin.signOut(accessToken);
  if (error) throw new Error(error.message);
}

export async function removeSupabaseUser(userId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().auth.admin.deleteUser(userId);
  if (error) throw new Error(error.message);
}
