import { z } from "zod";
import { mailProvider } from "@/lib/email";
import { missingRobotConfig, sharedRobotClient } from "@/lib/supabase/robot";

/** Delivery reports of the email service: delivered, opened, clicked, bounced, spam complaint. The signature is checked first. */
export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 200_000) return new Response(null, { status: 413 });
  const event = mailProvider()?.readEvent(body, request.headers) ?? null;
  if (event === "invalid") return Response.json({ error: "Invalid signature" }, { status: 401 });
  const ids = z.object({ newsletter: z.uuid().optional(), subscriber: z.uuid() }).safeParse(event?.tags);
  if (!event || !ids.success) return Response.json({ ignored: true });
  if (missingRobotConfig().length) return Response.json({ error: "Not configured" }, { status: 503 });
  try {
    const { error } = await (await sharedRobotClient()).rpc("newsletter_record_event", {
      p_newsletter: ids.data.newsletter ?? "00000000-0000-0000-0000-000000000000", // a confirmation email belongs to no issue
      p_subscriber: ids.data.subscriber, p_event: event.type, p_at: event.at,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("[newsletter] report:", e instanceof Error ? e.message : e);
    return Response.json({ error: "Please send it again" }, { status: 500 }); // the service repeats it
  }
  return Response.json({ ok: true });
}
