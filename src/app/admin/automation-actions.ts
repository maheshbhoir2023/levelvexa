"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { ARTICLES_TAG } from "@/lib/content";
import { IMAGE_BUCKET, imagePublicPrefix } from "@/lib/env";
import { describeError } from "@/lib/news/claude";
import { toWebCover } from "@/lib/news/cover";
import { isPaidProvider } from "@/lib/news/images";
import { logScheduling, regenerateImage, retryArticleImage, runAutomation, uploadCover } from "@/lib/news/pipeline";
import { nextFreeSlots } from "@/lib/schedule";
import { missingAutomationConfig } from "@/lib/supabase/robot";
import { formatIST } from "@/lib/time";

/** Every action re-checks the admin role, then writes with the admin's session (RLS applies). */

function failed(error: { message: string; code?: string }): ActionResult {
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do that." };
  if (error.code === "23505") return { ok: false, error: "That website is already in the list." };
  if (error.code === "P0001") return { ok: false, error: error.message }; // our own database rules: safe to show
  console.error("[automation action]", error.code, error.message);
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}

/** "all": research, then write the waiting stories. The other two do only that part. */
export async function runNewsNow(what: "all" | "research" | "process"): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (what !== "all" && what !== "research" && what !== "process") return { ok: false, error: "Unknown task." };
  const missing = missingAutomationConfig();
  if (missing.length) return { ok: false, error: `Set these environment variables first: ${missing.join(", ")}` };
  const task = what === "process" ? "process" : "research";
  const { data: blocked, error } = await supabase.rpc("automation_block_reason", { p_task: task });
  if (error) return failed(error);
  if (blocked) return { ok: false, error: `Not started. ${blocked}` };
  const { data: running } = await supabase.from("automation_runs").select("id").eq("task", task).eq("status", "running").limit(1);
  if (running?.length) return { ok: false, error: "This job is already running." };
  after(() => runAutomation(task, "manual", what === "research"));
  return { ok: true, message: "Started. This takes a few minutes. The page updates by itself." };
}

export async function setAutomationEnabled(enabled: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("automation_settings")
    .update({ enabled: enabled === true, updated_at: new Date().toISOString() })
    .eq("id", true)
    .select("research_time")
    .single();
  if (error) return failed(error);
  return {
    ok: true,
    message: enabled
      ? `Automation is on. Research runs every day from ${data.research_time.slice(0, 5)} IST.`
      : "Automation is paused. A story that is being written now is finished, then everything stops.",
  };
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

/** Why a paid picture may not be created now. The free built-in artwork is always allowed. */
async function pictureProblem(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"]): Promise<string | null> {
  const [agent, blocked] = await Promise.all([
    supabase.from("automation_agents").select("enabled").eq("name", "image").maybeSingle(),
    isPaidProvider() ? supabase.rpc("automation_block_reason", { p_task: "image" }) : null,
  ]);
  if (agent.data && !agent.data.enabled) return "The image agent is switched off. Switch it on in the AI Agents tab.";
  return blocked?.data ?? blocked?.error?.message ?? null;
}

/** Creates the missing picture, then sends the article to Pending Approval. */
export async function retryImage(articleId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(articleId).success) return { ok: false, error: "Invalid article." };
  const problem = await pictureProblem(supabase);
  if (problem) return { ok: false, error: problem };
  try {
    await retryArticleImage(supabase, articleId);
    return { ok: true, message: "Picture added. The article is now in Pending Approval." };
  } catch (e) {
    return { ok: false, error: describeError(e) };
  }
}

const id = z.uuid();

// ---------------------------------------------------------------------------
// Picture library
// ---------------------------------------------------------------------------

/** Creates another picture. The article keeps its old one until the new one is approved. */
export async function regeneratePicture(articleId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(articleId).success) return { ok: false, error: "Invalid article." };
  const problem = await pictureProblem(supabase);
  if (problem) return { ok: false, error: problem };
  try {
    await regenerateImage(supabase, articleId);
    return { ok: true, message: "New picture created. Approve it to use it in the article." };
  } catch (e) {
    return { ok: false, error: describeError(e) };
  }
}

/** Approves a picture and puts it on its article. */
export async function approvePicture(imageId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(imageId).success) return { ok: false, error: "Invalid picture." };
  const { error } = await supabase.rpc("admin_use_image", { p_id: imageId });
  if (error) return failed(error);
  updateTag(ARTICLES_TAG);
  return { ok: true, message: "Approved. The article uses this picture." };
}

const replaceSchema = z.object({
  articleId: id,
  url: z.string().max(2000).startsWith(imagePublicPrefix, "Upload the picture with the uploader."),
  alt: z.string().trim().min(5, "Describe what the picture shows.").max(250),
  license: z.string().trim().min(5, "Write who made the picture and why you may use it.").max(300),
});

/** Uses a picture uploaded by the admin. It is checked and saved again as a 1600×900 WebP. */
export async function replacePicture(input: { articleId: string; url: string; alt: string; license: string }): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = replaceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  const original = v.url.slice(imagePublicPrefix.length);
  if (!original.startsWith("articles/")) return { ok: false, error: "Upload the picture with the uploader." };
  try {
    const file = await supabase.storage.from(IMAGE_BUCKET).download(original);
    if (file.error) throw new Error("The uploaded picture could not be read.");
    const image = await toWebCover(Buffer.from(await file.data.arrayBuffer()));
    const { path, url } = await uploadCover(supabase, image, "articles");
    const info = { provider: "upload", model: null, prompt: "Uploaded by an admin", width: 1600, height: 900, bytes: image.length, created_at: new Date().toISOString() };
    const saved = await supabase.rpc("automation_record_image", { p_candidate_id: null, p_article_id: v.articleId, p_image: { url, path, alt: v.alt, info, license_note: v.license }, p_error: null });
    if (saved.error) return failed(saved.error);
    await supabase.storage.from(IMAGE_BUCKET).remove([original]);
    const used = await supabase.rpc("admin_use_image", { p_id: saved.data });
    if (used.error) return failed(used.error);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The picture could not be saved." };
  }
  updateTag(ARTICLES_TAG);
  return { ok: true, message: "Picture replaced." };
}

/** The database refuses to delete a picture that an article uses. */
export async function deletePicture(imageId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(imageId).success) return { ok: false, error: "Invalid picture." };
  const { data, error } = await supabase.from("generated_images").delete().eq("id", imageId).select("path");
  if (error) return failed(error);
  if (!data.length) return { ok: false, error: "This picture was already deleted." };
  if (data[0].path) {
    const file = await supabase.storage.from(IMAGE_BUCKET).remove([data[0].path]);
    if (file.error) return { ok: false, error: `Removed from the library, but the file is still in storage: ${data[0].path}` };
  }
  return { ok: true, message: "Picture deleted." };
}

// ---------------------------------------------------------------------------
// Agents, schedule and budget
// ---------------------------------------------------------------------------

const agentName = z.enum(["research", "verification", "writing", "seo", "image", "duplicate", "scheduling", "monitoring"]);

export async function setAgentEnabled(name: string, enabled: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = agentName.safeParse(name);
  if (!parsed.success) return { ok: false, error: "Unknown agent." };
  const { error } = await supabase.from("automation_agents").update({ enabled: enabled === true, updated_at: new Date().toISOString() }).eq("name", parsed.data);
  return error ? failed(error) : { ok: true, message: enabled ? "Agent switched on." : "Agent switched off." };
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter times as HH:MM, for example 08:00.");
const scheduleSchema = z
  .object({ research: time, writing: time, slots: z.array(time).min(1, "Add at least one publishing time.").max(12, "Add up to 12 publishing times.") })
  .refine((s) => s.writing > s.research, "Writing must start after research.");

export async function saveSchedule(input: { research: string; writing: string; slots: string[] }): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { research, writing, slots } = parsed.data;
  const { error } = await supabase
    .from("automation_settings")
    .update({ research_time: research, writing_time: writing, publish_slots: [...new Set(slots)].sort(), updated_at: new Date().toISOString() })
    .eq("id", true);
  return error ? failed(error) : { ok: true, message: "Schedule saved." };
}

const budgetSchema = z
  .object({
    daily: z.number().min(0.5, "The daily budget must be at least $0.50.").max(500),
    monthly: z.number().min(1, "The monthly budget must be at least $1.").max(10_000),
    warn: z.number().int().min(10).max(99),
  })
  .refine((b) => b.monthly >= b.daily, "The monthly budget must not be lower than the daily budget.");

export async function saveBudget(input: { daily: number; monthly: number; warn: number }): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { daily, monthly, warn } = parsed.data;
  const { error } = await supabase
    .from("automation_settings")
    .update({ daily_budget: daily, monthly_budget: monthly, budget_warn_percent: warn, updated_at: new Date().toISOString() })
    .eq("id", true);
  return error ? failed(error) : { ok: true, message: "Budget saved." };
}

/** Scheduling agent, started by the admin: gives every approved article the next free publishing time. */
export async function planApprovedArticles(): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const [agent, settings, approved, scheduled] = await Promise.all([
    supabase.from("automation_agents").select("enabled").eq("name", "scheduling").single(),
    supabase.from("automation_settings").select("publish_slots").single(),
    supabase.from("news_articles").select("id, title").eq("status", "approved").is("deleted_at", null).order("approved_at").limit(100),
    supabase.from("news_articles").select("scheduled_at").eq("status", "scheduled").is("deleted_at", null).limit(1000),
  ]);
  const problem = agent.error ?? settings.error ?? approved.error ?? scheduled.error;
  if (problem) return failed(problem);
  if (!agent.data!.enabled) return { ok: false, error: "The scheduling agent is switched off. Switch it on in the AI Agents tab." };
  if (!approved.data!.length) return { ok: false, error: "There are no approved articles without a time." };
  const times = nextFreeSlots(approved.data!.length, settings.data!.publish_slots, scheduled.data!.flatMap((s) => s.scheduled_at ?? []));
  let done = 0;
  for (const [i, a] of approved.data!.entries()) {
    if (!times[i]) break;
    // Only while it is still approved: the database checks this again.
    const { data, error } = await supabase.from("news_articles").update({ status: "scheduled", scheduled_at: times[i] }).eq("id", a.id).eq("status", "approved").is("deleted_at", null).select("id");
    if (error) return done ? { ok: false, error: `${done} scheduled, then: ${error.message}` } : failed(error);
    if (!data.length) continue;
    done++;
    await logScheduling(supabase, a.id, `Scheduled for ${formatIST(times[i])}`).catch((e) => console.error("[schedule]", e));
  }
  updateTag(ARTICLES_TAG);
  return { ok: true, message: `${done} ${done === 1 ? "article" : "articles"} scheduled.` };
}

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
