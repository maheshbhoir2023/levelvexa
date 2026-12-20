"use server";

import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { describeError } from "@/lib/news/claude";
import { retryArticleImage, runAutomation } from "@/lib/news/pipeline";
import { missingAutomationConfig } from "@/lib/supabase/robot";

/** Every action re-checks the admin role, then writes with the admin's session (RLS applies). */

function failed(error: { message: string; code?: string }): ActionResult {
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do that." };
  if (error.code === "23505") return { ok: false, error: "That website is already in the list." };
  console.error("[automation action]", error.code, error.message);
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}

export async function runNewsNow(task: "research" | "process"): Promise<ActionResult> {
  await requireAdmin();
  if (task !== "research" && task !== "process") return { ok: false, error: "Unknown task." };
  const missing = missingAutomationConfig();
  if (missing.length) return { ok: false, error: `Set these environment variables first: ${missing.join(", ")}` };
  after(() => runAutomation(task, "manual"));
  return { ok: true, message: "Started. This takes a few minutes. The page updates by itself." };
}

export async function setAutomationEnabled(enabled: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("automation_settings").update({ enabled: enabled === true, updated_at: new Date().toISOString() }).eq("id", true);
  return error ? failed(error) : { ok: true, message: enabled ? "Automation is on. The next research starts at 8:00 AM IST." : "Automation is paused. Scheduled work has stopped." };
}

export async function saveDailyLimit(limit: number): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = z.number().int().min(1).max(10).safeParse(limit);
  if (!parsed.success) return { ok: false, error: "The daily target must be between 1 and 10." };
  const { error } = await supabase.from("automation_settings").update({ daily_limit: parsed.data, updated_at: new Date().toISOString() }).eq("id", true);
  return error ? failed(error) : { ok: true, message: "Daily target saved." };
}

/** Puts a failed, expired or unconfirmed story back in the queue and starts writing. */
export async function retryCandidate(candidateId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(candidateId).success) return { ok: false, error: "Invalid story." };
  const { data, error } = await supabase.rpc("admin_requeue_candidate", { p_id: candidateId });
  if (error) return failed(error);
  if (!data) return { ok: false, error: "This story cannot be tried again. Refresh the page." };
  if (missingAutomationConfig().length) return { ok: true, message: "Back in the queue. It will be written once the setup is complete." };
  after(() => runAutomation("process", "manual"));
  return { ok: true, message: "Back in the queue. The sources are checked again before writing." };
}

export async function dismissCandidate(candidateId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(candidateId).success) return { ok: false, error: "Invalid story." };
  const { data, error } = await supabase.rpc("admin_dismiss_candidate", { p_id: candidateId });
  if (error) return failed(error);
  return data ? { ok: true, message: "Story dismissed." } : { ok: false, error: "This story cannot be dismissed. Refresh the page." };
}

/** Creates the missing picture, then sends the article to Pending Approval. */
export async function retryImage(articleId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(articleId).success) return { ok: false, error: "Invalid article." };
  try {
    await retryArticleImage(supabase, articleId);
    return { ok: true, message: "Picture added. The article is now in Pending Approval." };
  } catch (e) {
    return { ok: false, error: describeError(e) };
  }
}

const id = z.uuid();

const sourceSchema = z.object({
  name: z.string().trim().min(2, "Enter the name of the website.").max(120),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, ""))
    .refine((v) => /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(v), "Enter a website address such as minecraft.net."),
  kind: z.enum(["official", "press"]),
  feed_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//i.test(v), "The feed address must start with https://.")
    .transform((v) => v || null),
}).refine((s) => {
  // The server downloads this address, so it must belong to the website itself.
  if (!s.feed_url) return true;
  const host = new URL(s.feed_url).hostname.toLowerCase();
  return host === s.domain || host.endsWith(`.${s.domain}`);
}, "The feed must be on the same website.");

export async function addTrustedSource(input: { name: string; domain: string; kind: "official" | "press"; feed_url: string }): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = sourceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { error } = await supabase.from("trusted_sources").insert(parsed.data);
  return error ? failed(error) : { ok: true, message: `${parsed.data.domain} added.` };
}

export async function setTrustedSourceActive(sourceId: string, active: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(sourceId).success) return { ok: false, error: "Invalid source." };
  const { error } = await supabase.from("trusted_sources").update({ is_active: active === true }).eq("id", sourceId);
  return error ? failed(error) : { ok: true, message: active ? "Source switched on." : "Source switched off." };
}

export async function markNotificationsRead(notificationId?: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  let q = supabase.from("admin_notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (notificationId !== undefined) {
    if (!id.safeParse(notificationId).success) return { ok: false, error: "Invalid notification." };
    q = q.eq("id", notificationId);
  }
  const { error } = await q;
  return error ? failed(error) : { ok: true };
}
