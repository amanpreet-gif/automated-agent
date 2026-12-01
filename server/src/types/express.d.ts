import type { SupabaseClient, User } from "@supabase/supabase-js";

declare global {
  namespace Express {
    interface Request {
      user?: User;
      /** Supabase client acting AS the user, so Row Level Security applies. */
      db?: SupabaseClient;
    }
  }
}
export {};
