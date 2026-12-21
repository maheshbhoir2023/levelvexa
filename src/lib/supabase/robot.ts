import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/env";

/** Names of the settings that are still missing (never their values). */
export function missingRobotConfig(): string[] {
  const missing: string[] = [];
  if (!isSupabaseConfigured) missing.push("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  for (const name of ["NEWS_ROBOT_EMAIL", "NEWS_ROBOT_PASSWORD"]) if (!process.env[name]) missing.push(name);
  return missing;
}

/** News automation also needs the AI key. */
export const missingAutomationConfig = () => [...missingRobotConfig(), ...(process.env.ANTHROPIC_API_KEY ? [] : ["ANTHROPIC_API_KEY"])];

/**
 * Signs in as the news robot: a normal Supabase user with the role 'automation'.
 * It uses the publishable key, so Row Level Security applies. No service-role key is needed.
 */
export async function createRobotClient() {
  const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await supabase.auth.signInWithPassword({
    email: process.env.NEWS_ROBOT_EMAIL!,
    password: process.env.NEWS_ROBOT_PASSWORD!,
  });
  if (error) throw new Error(`The news robot could not sign in: ${error.message}`);
  const { data: isRobot } = await supabase.rpc("is_automation");
  if (!isRobot) throw new Error("The news robot account does not have the role 'automation'. See docs/NEWS_AUTOMATION.md.");
  return supabase;
}

export type RobotClient = Awaited<ReturnType<typeof createRobotClient>>;

let shared: { client: Promise<RobotClient>; until: number } | null = null;
/** One signed-in robot for small calls (sign-ups, email reports), so not every visitor causes a login. */
export function sharedRobotClient(): Promise<RobotClient> {
  if (!shared || shared.until < Date.now()) {
    const client = createRobotClient();
    shared = { client, until: Date.now() + 45 * 60_000 }; // a login is valid for one hour
    client.catch(() => (shared = null));
  }
  return shared.client;
}
