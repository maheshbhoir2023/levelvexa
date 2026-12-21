import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

// Slows down guessing of the secret.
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

/** Checks the secret of a scheduled call. Returns the error response, or null when the call is allowed. */
export function rejectUnlessCron(request: Request): Response | null {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (tooManyFailures(ip)) return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": "600" } });
  const secret = process.env.CRON_SECRET || process.env.AUTOMATION_SECRET || "";
  const sent = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (secret.length < 32 || !timingSafeEqual(digest(sent), digest(secret))) {
    recordFailure(ip);
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
