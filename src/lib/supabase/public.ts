import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/env";

/**
 * Anonymous, cookie-free client for public pages and cached functions.
 * It can only see what RLS allows visitors to see (published articles, active categories).
 */
export function createSupabasePublicClient() {
  return createClient<Database>(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
