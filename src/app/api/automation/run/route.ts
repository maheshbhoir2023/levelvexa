import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { runAutomation } from "@/lib/news/pipeline";
import { missingAutomationConfig } from "@/lib/supabase/robot";

/** The work runs after the response, within this limit (seconds). */
export const maxDuration = 300;

// Slows down guessing of the secret. The database limits the number of real runs.
const failures = new Map<string, { count: number; until: number }>();
function tooManyFailures(ip: string) {
  const f = failures.get(ip);
  if (f && f.until < Date.now()) failures.delete(ip);
  return (failures.get(ip)?.count ?? 0) >= 10;
}
function recordFailure(ip: string) {
  if (failures.size > 5000) failures.clear();
  failures.set(ip, { count: (failures.get(ip)?.count ?? 0) + 1, until: Date.now() + 10 * 60_000 });
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Called by the database schedule: POST { "task": "research" | "process" } with the shared secret. */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (tooManyFailures(ip)) return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": "600" } });
  const secret = process.env.CRON_SECRET || process.env.AUTOMATION_SECRET || "";
  const sent = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (secret.length < 32 || !timingSafeEqual(digest(sent), digest(secret))) {
    recordFailure(ip);
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const task = body?.task;
  if (task !== "research" && task !== "process") return Response.json({ error: "Unknown task" }, { status: 400 });
  const missing = missingAutomationConfig();
  if (missing.length) return Response.json({ error: `Missing configuration: ${missing.join(", ")}` }, { status: 503 });

  after(() => runAutomation(task, "cron"));
  return Response.json({ accepted: task }, { status: 202 });
}
