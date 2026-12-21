import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

const schema = z.object({ metric: z.enum(["LCP", "INP", "CLS", "FCP", "TTFB"]), value: z.number().min(0).max(599_999), path: z.string().max(200).regex(/^\/[a-z0-9/_-]*$/), mobile: z.boolean() });

/** Page speed values, sent only by visitors who allowed statistics. No address, cookie or browser name is stored. */
export async function POST(request: Request) {
  const text = await request.text();
  let raw: unknown = null;
  try {
    if (text.length < 1000) raw = JSON.parse(text);
  } catch {
    // not JSON: refused below
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return new Response(null, { status: 400 });
  if (isSupabaseConfigured) {
    const v = parsed.data;
    const { error } = await createSupabasePublicClient().rpc("record_web_vital", { p_metric: v.metric, p_value: v.value, p_path: v.path, p_mobile: v.mobile });
    if (error) console.error("[vitals]", error.message);
  }
  return new Response(null, { status: 204 });
}
