import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminSession = {
  id: string;
  email: string;
  displayName: string;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
};

/**
 * Returns the signed-in admin, or null. The role is read from public.profiles on the
 * server for every request; nothing from the browser (cookies, form fields, JWT claims)
 * is trusted as a role.
 */
export const getAdmin = cache(async (): Promise<AdminSession | null> => {
  await connection(); // always per-request, even before Supabase is configured
  if (!isSupabaseConfigured) return null;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, display_name, role")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile || profile.role !== "admin") return null;

  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.display_name || profile.email.split("@")[0],
    supabase,
  };
});

/** Use at the top of every admin page and Server Action. */
export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
