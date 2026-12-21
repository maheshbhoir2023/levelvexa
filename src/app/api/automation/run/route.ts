import { after } from "next/server";
import { rejectUnlessCron } from "@/lib/cron-auth";
import { runAutomation } from "@/lib/news/pipeline";
import { missingAutomationConfig } from "@/lib/supabase/robot";

/** The work runs after the response, within this limit (seconds). */
export const maxDuration = 300;

/** Called by the database schedule: POST { "task": "research" | "process" } with the shared secret. */
export async function POST(request: Request) {
  const denied = rejectUnlessCron(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const task = body?.task;
  if (task !== "research" && task !== "process") return Response.json({ error: "Unknown task" }, { status: 400 });
  const missing = missingAutomationConfig();
  if (missing.length) return Response.json({ error: `Missing configuration: ${missing.join(", ")}` }, { status: 503 });

  after(() => runAutomation(task, "cron"));
  return Response.json({ accepted: task }, { status: 202 });
}
