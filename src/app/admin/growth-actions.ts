"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { ActionResult } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import type { Json, Platform } from "@/lib/database.types";
import { missingMailConfig, sendMails } from "@/lib/email";
import { getLetterMaterial, getNewsletter, getPost, getSeo, getSettings } from "@/lib/growth/admin-data";
import { contentSchema, personalize, renderNewsletter } from "@/lib/growth/newsletter";
import { missingSocialConfig } from "@/lib/growth/publish";
import { aiProblem, draftNewsletter, draftSocial, reviewWithAi, runGrowth, type GrowthTask } from "@/lib/growth/run";
import { cleanTag, isPostUrl, PLATFORMS, platformList, postProblems } from "@/lib/growth/social";
import { describeError } from "@/lib/news/claude";
import { SITE_TAG } from "@/lib/public-settings";
import { dayIST, isDay } from "@/lib/schedule";
import { missingRobotConfig } from "@/lib/supabase/robot";
import { formatIST, istToUtcIso } from "@/lib/time";

/** Every action re-checks the admin role, then writes with the admin's session (RLS and triggers apply). */

const id = z.uuid();
const bad = (error: string): ActionResult => ({ ok: false, error });
const ok = (message: string): ActionResult => ({ ok: true, message });
const firstIssue = (e: z.ZodError) => bad(e.issues[0].message);
const CHANGED = "This was changed in the meantime. Refresh the page and look at it again.";

function failed(error: { message: string; code?: string }): ActionResult {
  if (error.code === "42501") return bad("You are not allowed to do that.");
  if (error.code === "23505") return bad("That already exists.");
  if (error.code === "23514") return bad("One of the values is not allowed.");
  if (error.code === "P0001") return bad(error.message); // our own database rules: safe to show
  console.error("[growth action]", error.code, error.message);
  return bad("Something went wrong while saving. Please try again.");
}

/** Starts sending or publishing without waiting for the next 5-minute check. */
function startNow(task: GrowthTask) {
  if (!missingRobotConfig().length) after(() => runGrowth(task, "manual"));
}

// ---------------------------------------------------------------------------
// Social media
// ---------------------------------------------------------------------------
export async function createPosts(articleId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(articleId).success) return bad("Choose an article.");
  try {
    return ok(await draftSocial(supabase, articleId, null, await aiProblem(supabase)));
  } catch (e) {
    return bad(describeError(e));
  }
}

const postSchema = z.object({
  title: z.string().trim().max(150, "The title is too long."),
  body: z.string().trim().min(1, "Write the text first.").max(5000, "The text is too long."),
  script: z.string().trim().max(5000, "The script is too long.").transform((v) => v || null),
  hashtags: z.array(z.string()).max(15, "Use fewer hashtags."),
  image_concept: z.string().trim().max(1000, "The image idea is too long.").transform((v) => v || null),
  campaign_id: id.nullable(),
});
export type PostInput = z.input<typeof postSchema>;

export async function savePost(postId: string, input: PostInput): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = postSchema.safeParse(input);
  if (!id.safeParse(postId).success) return bad("Invalid post.");
  if (!p.success) return firstIssue(p.error);
  const hashtags = [...new Set(p.data.hashtags.map(cleanTag).filter((t) => t.length > 1))];
  const { data, error } = await supabase.from("social_media_posts").update({ ...p.data, hashtags }).eq("id", postId).select("id");
  if (error) return failed(error);
  return data.length ? ok("Saved. A changed text needs your approval.") : bad("This post does not exist any more.");
}

/** Approves exactly the version that the admin has on the screen (seen = its last change). */
export async function approvePost(postId: string, seen: string, at: { date: string; time: string } | null): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const post = await getPost(postId);
  if (!post) return bad("This post does not exist any more.");
  const name = PLATFORMS[post.platform].name;
  const problem = postProblems(post)[0];
  if (problem) return bad(problem);
  const when = at && isDay(at.date) ? istToUtcIso(at.date, at.time) : null;
  if (at && !when) return bad("Choose a date and a time.");
  if (when && Date.parse(when) < Date.now() - 60_000) return bad("Choose a time in the future.");
  const { data: account } = await supabase.from("social_media_accounts").select("use_api, enabled").eq("platform", post.platform).single();
  const byApi = !!account?.use_api && account.enabled;
  if (byApi && missingSocialConfig(post.platform).length)
    return bad(`Automatic publishing is on, but settings are missing: ${missingSocialConfig(post.platform).join(", ")}. Add them, or switch it off in Settings.`);
  if (byApi && post.platform === "instagram" && !post.article?.featured_image) return bad("Instagram needs a picture. Add a featured image to the article first.");
  const { data, error } = await supabase.from("social_media_posts").update({ status: "approved", scheduled_at: when }).eq("id", postId).eq("updated_at", seen).in("status", ["draft", "failed"]).select("id");
  if (error) return failed(error);
  if (!data.length) return bad(CHANGED);
  if (!byApi) return ok(`Approved. Publish it by hand on ${name}, then enter the link to the post here.`);
  if (!when) startNow("social");
  return ok(when ? `Approved. It is sent to ${name} at ${formatIST(when)}.` : `Approved. It is sent to ${name} now. Refresh the page in a moment to see the result.`);
}

export async function setPostStatus(postId: string, status: "draft" | "rejected"): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(postId).success || (status !== "draft" && status !== "rejected")) return bad("Invalid request.");
  const { data, error } = await supabase.from("social_media_posts").update({ status }).eq("id", postId).select("id");
  if (error) return failed(error);
  if (!data.length) return bad("This post does not exist any more.");
  return ok(status === "draft" ? "Back in the drafts. It is not published." : "Rejected. It is not published.");
}

/** After publishing by hand. The link shows that the post is really online. */
export async function markPublished(postId: string, url: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const post = await getPost(postId);
  if (!post) return bad("This post does not exist any more.");
  const link = String(url).trim();
  if (link.length > 500 || !isPostUrl(post.platform, link)) return bad(`Enter the link to the post on ${PLATFORMS[post.platform].name}, starting with https://`);
  const { data, error } = await supabase.from("social_media_posts").update({ status: "published", external_url: link }).eq("id", postId).in("status", ["approved", "failed"]).select("id");
  if (error) return failed(error);
  return data.length ? ok("Saved as published.") : bad("Approve the post first.");
}

const accountSchema = z.object({
  platform: z.enum(platformList as [Platform, ...Platform[]]),
  handle: z.string().trim().max(100).transform((v) => v || null),
  profile_url: z.string().trim().max(300).transform((v) => v || null),
  enabled: z.boolean(),
  use_api: z.boolean(),
});
export type AccountInput = z.input<typeof accountSchema>;

export async function saveAccount(input: AccountInput): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = accountSchema.safeParse(input);
  if (!p.success) return firstIssue(p.error);
  const { platform, ...v } = p.data;
  const name = PLATFORMS[platform].name;
  if (v.profile_url && !isPostUrl(platform, v.profile_url)) return bad(`Enter the link to your profile on ${name}, starting with https://`);
  if (v.use_api && platform === "youtube") return bad("YouTube needs a finished video. Please upload it in YouTube Studio.");
  if (v.use_api && missingSocialConfig(platform).length) return bad(`These settings are missing on the server: ${missingSocialConfig(platform).join(", ")}`);
  const { error } = await supabase.from("social_media_accounts").update(v).eq("platform", platform);
  if (error) return failed(error);
  updateTag(SITE_TAG);
  return ok(`${name} saved.`);
}

// ---------------------------------------------------------------------------
// Newsletter
// ---------------------------------------------------------------------------
export async function createNewsletter(kind: "weekly" | "daily", date: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if ((kind !== "weekly" && kind !== "daily") || !isDay(date) || date < dayIST(Date.now())) return bad("Choose today or a later day.");
  const exists = "There is already an issue for this day. Open it in the list.";
  let newId: string | null;
  try {
    const { newsletter_time } = await getSettings();
    const { data: known } = await supabase.from("newsletters").select("id").eq("kind", kind).eq("issue_date", date).neq("status", "cancelled").limit(1);
    if (known?.length) return bad(exists);
    newId = await draftNewsletter(supabase, kind, date, newsletter_time, new Map());
    if (!newId) {
      // Without new articles the admin starts with an empty issue
      const { data, error } = await supabase
        .from("newsletters")
        .insert({ kind, issue_date: date, subject: kind === "weekly" ? "Gaming Weekly" : "Today in gaming", scheduled_at: istToUtcIso(date, newsletter_time.slice(0, 5)) })
        .select("id")
        .single();
      if (error) return error.code === "23505" ? bad(exists) : failed(error);
      newId = data.id;
    }
  } catch (e) {
    return bad(describeError(e));
  }
  redirect(`/admin/growth/newsletter/${newId}`);
}

const letterSchema = z.object({
  subject: z.string().trim().min(3, "Write a subject.").max(150, "The subject is too long."),
  preheader: z.string().trim().max(200, "The preview text is too long."),
  content: contentSchema,
  date: z.string().refine(isDay, "Choose a date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time."),
});
export type LetterInput = z.input<typeof letterSchema>;

export async function saveNewsletter(letterId: string, input: LetterInput): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = letterSchema.safeParse(input);
  if (!id.safeParse(letterId).success) return bad("Invalid newsletter.");
  if (!p.success) return firstIssue(p.error);
  const { subject, preheader, content, date, time } = p.data;
  const { data, error } = await supabase
    .from("newsletters")
    .update({ subject, preheader, content: content as unknown as Json, scheduled_at: istToUtcIso(date, time) })
    .eq("id", letterId)
    .eq("status", "draft")
    .select("id");
  if (error) return failed(error);
  return data.length ? ok("Saved. Look at the preview, then approve it.") : bad("This newsletter can no longer be changed.");
}

async function render(letterId: string) {
  const [n, material, s] = await Promise.all([getNewsletter(letterId), getLetterMaterial(), getSettings()]);
  if (!n) return null;
  return { n, mail: renderNewsletter({ kind: n.kind, subject: n.subject, preheader: n.preheader, issueDate: n.issue_date, content: n.content, ...material, address: s.newsletter_address ?? "" }) };
}

/** Freezes the email. The server sends it at the planned time, or at once. */
export async function approveNewsletter(letterId: string, seen: string, now: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const missing = missingMailConfig();
  if (missing.length) return bad(`The email service is not set up. Missing settings: ${missing.join(", ")}`);
  const r = await render(letterId);
  if (!r) return bad("This newsletter does not exist any more.");
  const { n, mail } = r;
  if (!mail.articles && !n.content.releases.length) return bad("Add at least one published article or one game release.");
  if (mail.articles < n.content.articles.length || mail.products < n.content.products.length) return bad("One of the chosen articles or products is not public any more. Remove it first.");
  if (!n.audience) return bad("Nobody has a confirmed subscription for this newsletter yet.");
  if (!now && (!n.scheduled_at || Date.parse(n.scheduled_at) < Date.now())) return bad("The planned time is over. Save a later time, or send it now.");
  const { data, error } = await supabase
    .from("newsletters")
    .update({ status: "approved", html: mail.html, body_text: mail.text, ...(now ? { scheduled_at: new Date().toISOString() } : {}) })
    .eq("id", letterId)
    .eq("updated_at", seen)
    .eq("status", "draft")
    .select("scheduled_at");
  if (error) return failed(error);
  if (!data.length) return bad(CHANGED);
  if (now) startNow("newsletter");
  return ok(now ? "Approved. Sending starts now." : `Approved. It is sent at ${formatIST(data[0].scheduled_at)}.`);
}

export async function setNewsletterStatus(letterId: string, status: "draft" | "cancelled"): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(letterId).success || (status !== "draft" && status !== "cancelled")) return bad("Invalid request.");
  const { data, error } = await supabase.from("newsletters").update({ status }).eq("id", letterId).select("id");
  if (error) return failed(error);
  if (!data.length) return bad("This newsletter does not exist any more.");
  return ok(status === "draft" ? "The approval is taken back. You can edit it again." : "Cancelled. No more emails of this issue are sent.");
}

/** Sends the saved version only to the admin who is signed in. */
export async function sendTestMail(letterId: string): Promise<ActionResult> {
  const { email } = await requireAdmin();
  const r = await render(letterId);
  if (!r) return bad("This newsletter does not exist any more.");
  const reader = { token: "00000000-0000-0000-0000-000000000000", deals: true, newsletterId: letterId };
  const sent = await sendMails([{ to: email, subject: `[Test] ${r.n.subject}`, html: personalize(r.mail.html, reader), text: personalize(r.mail.text, reader) }], `test-${letterId}-${Date.now()}`);
  return sent.outcome === "sent" ? ok(`Test sent to ${email}. The unsubscribe link in a test does not work.`) : bad(sent.error);
}

/** Deletes a person with the sending history, for example after a request under data protection law. */
export async function deleteSubscriber(subscriberId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(subscriberId).success) return bad("Invalid subscriber.");
  const { data, error } = await supabase.from("newsletter_subscribers").delete().eq("id", subscriberId).select("id");
  if (error) return failed(error);
  return data.length ? ok("Deleted.") : bad("This subscriber does not exist any more.");
}

// ---------------------------------------------------------------------------
// Advertisements
// ---------------------------------------------------------------------------
export async function setAdsEnabled(enabled: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("automation_settings").update({ ads_enabled: enabled === true }).eq("id", true);
  if (error) return failed(error);
  updateTag(SITE_TAG);
  return ok(enabled ? "Ads are on in the active places." : "All ads are off.");
}

const adSchema = z.object({
  key: z.enum(["homepage_banner", "news_listing", "article_sidebar", "in_article", "footer"]),
  enabled: z.boolean(),
  ad_slot: z.string().trim().regex(/^\d{8,12}$|^$/, "The ad unit number has about 10 digits. You find it in AdSense.").transform((v) => v || null),
  position: z.number().int().min(1, "Choose a position from 1 to 12.").max(12, "Choose a position from 1 to 12."),
  devices: z.enum(["all", "desktop", "mobile"]),
});
export type AdInput = z.input<typeof adSchema>;

export async function savePlacement(input: AdInput): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = adSchema.safeParse(input);
  if (!p.success) return firstIssue(p.error);
  const { key, ...v } = p.data;
  if (v.enabled && !v.ad_slot) return bad("Enter the ad unit number first.");
  const { error } = await supabase.from("advertisement_placements").update(v).eq("key", key);
  if (error) return failed(error);
  updateTag(SITE_TAG);
  return ok("Saved.");
}

// ---------------------------------------------------------------------------
// Campaigns and income
// ---------------------------------------------------------------------------
const optionalDay = z.string().refine((v) => v === "" || isDay(v), "Enter a valid date.").transform((v) => v || null);
const campaignSchema = z
  .object({
    name: z.string().trim().min(3, "Write a name.").max(150),
    kind: z.enum(["sponsorship", "social", "newsletter", "partnership", "other"]),
    partner: z.string().trim().max(150).transform((v) => v || null),
    notes: z.string().trim().max(2000).transform((v) => v || null),
    starts_on: optionalDay,
    ends_on: optionalDay,
  })
  .refine((c) => !c.starts_on || !c.ends_on || c.ends_on >= c.starts_on, "The end is before the start.");
export type CampaignInput = z.input<typeof campaignSchema>;

export async function addCampaign(input: CampaignInput): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = campaignSchema.safeParse(input);
  if (!p.success) return firstIssue(p.error);
  const utm = p.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 70)
    .replace(/^-+|-+$/g, "");
  if (!utm) return bad("Use Latin letters or numbers in the name.");
  const { error } = await supabase.from("marketing_campaigns").insert({ ...p.data, utm_campaign: utm });
  if (error) return error.code === "23505" ? bad("A campaign with this name already exists.") : failed(error);
  return ok("Campaign saved as a draft. It costs nothing and starts nothing by itself.");
}

export async function setCampaignStatus(campaignId: string, status: "approved" | "finished" | "cancelled"): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(campaignId).success || !["approved", "finished", "cancelled"].includes(status)) return bad("Invalid request.");
  const { error } = await supabase.from("marketing_campaigns").update({ status }).eq("id", campaignId);
  return error ? failed(error) : ok("Saved.");
}

const incomeSchema = z.object({
  kind: z.enum(["sponsorship", "adsense", "other"]),
  amount: z.number({ error: "Enter the amount." }).positive("Enter the amount.").max(9_999_999_999, "The amount is too high."),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a currency code such as INR or USD."),
  received_on: z.string().refine(isDay, "Choose the day of the payment."),
  reference: z.string().trim().min(3, "Enter the invoice or payment number.").max(200),
  campaign_id: id.nullable(),
});
export type IncomeInput = z.input<typeof incomeSchema>;

export async function addIncome(input: IncomeInput): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = incomeSchema.safeParse(input);
  if (!p.success) return firstIssue(p.error);
  if (p.data.received_on > dayIST(Date.now())) return bad("Enter only money that has already arrived.");
  const { error } = await supabase.from("revenue_entries").insert({ ...p.data, amount: Math.round(p.data.amount * 100) / 100 });
  if (error) return error.code === "23505" ? bad("This payment number is already in the list.") : failed(error);
  return ok("Income saved.");
}

export async function deleteIncome(entryId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(entryId).success) return bad("Invalid entry.");
  const { error } = await supabase.from("revenue_entries").delete().eq("id", entryId);
  return error ? failed(error) : ok("Deleted.");
}

// ---------------------------------------------------------------------------
// Advice, SEO review, automation
// ---------------------------------------------------------------------------
export async function decideAdvice(adviceId: string, status: "accepted" | "done" | "dismissed"): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(adviceId).success || !["accepted", "done", "dismissed"].includes(status)) return bad("Invalid request.");
  const { error } = await supabase.from("growth_recommendations").update({ status }).eq("id", adviceId);
  return error ? failed(error) : ok("Saved.");
}

export async function reviewArticleSeo(articleId: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!id.safeParse(articleId).success) return bad("Invalid article.");
  try {
    const { audits } = await getSeo(28);
    const audit = audits.find((a) => a.article.id === articleId);
    if (!audit) return bad("This article is not published.");
    const pages = audits.filter((a) => a !== audit).slice(0, 60).map((a) => ({ path: `/news/${a.article.slug}`, title: a.article.title }));
    return ok(`${await reviewWithAi(supabase, articleId, audit.issues.map((i) => `${i.text} (${i.found})`), pages)}. You find suggestions in AI Growth Assistant.`);
  } catch (e) {
    return bad(describeError(e));
  }
}

export async function runGrowthNow(task: GrowthTask): Promise<ActionResult> {
  await requireAdmin();
  if (task !== "growth" && task !== "social" && task !== "newsletter") return bad("Unknown task.");
  const missing = missingRobotConfig();
  if (missing.length) return bad(`Set these environment variables first: ${missing.join(", ")}`);
  after(() => runGrowth(task, "manual"));
  return ok("Started. Refresh the page in one or two minutes to see the result.");
}

const settingsSchema = z.object({
  growth_enabled: z.boolean(),
  growth_time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time."),
  social_drafts: z.boolean(),
  newsletter_drafts: z.boolean(),
  newsletter_weekday: z.number().int().min(1).max(7),
  newsletter_time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time."),
  newsletter_address: z.string().trim().max(300, "The address is too long.").transform((v) => v || null),
});
export type GrowthSettings = z.input<typeof settingsSchema>;

export async function saveGrowthSettings(input: GrowthSettings): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const p = settingsSchema.safeParse(input);
  if (!p.success) return firstIssue(p.error);
  const { error } = await supabase
    .from("automation_settings")
    .update({ ...p.data, updated_at: new Date().toISOString() })
    .eq("id", true);
  return error ? failed(error) : ok("Settings saved.");
}
