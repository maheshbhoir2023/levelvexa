import { z } from "zod";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/** One-click unsubscribe button of mail programs (RFC 8058): a POST without any page. */
export async function POST(request: Request) {
  const q = new URL(request.url).searchParams;
  const token = z.uuid().safeParse(q.get("t"));
  if (!token.success) return Response.json({ error: "Invalid link" }, { status: 400 });
  const { error } = await createSupabasePublicClient().rpc("newsletter_unsubscribe", { p_token: token.data, p_newsletter: z.uuid().safeParse(q.get("n")).data ?? null });
  if (error) {
    console.error("[newsletter] unsubscribe:", error.message);
    return Response.json({ error: "Please try again" }, { status: 500 });
  }
  return Response.json({ unsubscribed: true });
}

/** People who open the address in a browser get the normal page. */
export function GET(request: Request) {
  return Response.redirect(new URL(`/newsletter/unsubscribe${new URL(request.url).search}`, request.url), 302);
}
