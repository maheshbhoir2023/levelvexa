import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { rejectUnlessCron } from "@/lib/cron-auth";
import { isSupabaseConfigured } from "@/lib/env";
import { STORE_TAG } from "@/lib/store/data";
import { refreshPrices } from "@/lib/store/prices";
import { createRobotClient } from "@/lib/supabase/robot";

export const maxDuration = 300;

/** Called every hour by the database schedule (migration 013) with the shared secret. */
export async function POST(request: Request) {
  const denied = rejectUnlessCron(request);
  if (denied) return denied;
  if (!isSupabaseConfigured || !process.env.NEWS_ROBOT_EMAIL || !process.env.NEWS_ROBOT_PASSWORD) {
    return Response.json({ error: "Missing configuration: Supabase, NEWS_ROBOT_EMAIL, NEWS_ROBOT_PASSWORD" }, { status: 503 });
  }
  after(async () => {
    try {
      const r = await refreshPrices(await createRobotClient(), 6, 300);
      if (r.updated) revalidateTag(STORE_TAG, { expire: 0 });
      if (r.failed) console.error(`[store] prices: ${r.updated} updated, ${r.failed} failed:`, r.problems.join("; "));
    } catch (e) {
      console.error("[store] price update stopped:", e instanceof Error ? e.message : e);
    }
  });
  return Response.json({ accepted: true }, { status: 202 });
}
