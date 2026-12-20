import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/** Database connection check: GET /api/health. Returns no secrets. */
export async function GET() {
  await connection();
  if (!isSupabaseConfigured) {
    return Response.json({ status: "degraded", supabase: "not_configured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const started = performance.now();
  const { error } = await createSupabasePublicClient().from("game_categories").select("id", { count: "exact", head: true });
  const latencyMs = Math.round(performance.now() - started);
  return Response.json(
    { status: error ? "error" : "ok", supabase: error ? "unreachable" : "connected", latencyMs },
    { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
