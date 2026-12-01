import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env";

const authOpts = { persistSession: false, autoRefreshToken: false } as const;

/** Client that acts as the signed-in user. Row Level Security applies. */
export function createUserClient(accessToken: string): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: authOpts,
  });
}

/** Server-only service-role client for the n8n callback and fixed-profile development test route. */
export const adminClient: SupabaseClient | null = env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: authOpts })
  : null;
