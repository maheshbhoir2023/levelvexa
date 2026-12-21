import { after } from "next/server";
import { rejectUnlessCron } from "@/lib/cron-auth";
import { emailAlerts } from "@/lib/news/notify";
import { runAutomation } from "@/lib/news/pipeline";
import { createRobotClient, missingAutomationConfig } from "@/lib/supabase/robot";

/** The work runs after the response, within this limit (seconds). */
export const maxDuration = 300;

/** Called by the database schedule: POST { "task": "research" | "process" | "email" } with the shared secret. */
export async function POST(request: Request) {
  const denied = rejectUnlessCron(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const task = body?.task;
  if (task !== "research" && task !== "process" && task !== "email") return Response.json({ error: "Unknown task" }, { status: 400 });
  const missing = missingAutomationConfig();
  if (missing.length) return Response.json({ error: `Missing configuration: ${missing.join(", ")}` }, { status: 503 });

  after(async () => {
    if (task !== "email") return runAutomation(task, "cron");
    try {
      await emailAlerts(await createRobotClient());
    } catch (e) {
      console.error("[news] alerts:", e instanceof Error ? e.message : e);
    }
  });
  return Response.json({ accepted: task }, { status: 202 });
}
