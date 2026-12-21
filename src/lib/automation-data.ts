import "server-only";
import { z } from "zod";
import { listAdminArticles } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";
import type { AgentName, ArticleStatus, CandidateStatus } from "@/lib/database.types";
import { imageInfoSchema } from "@/lib/news/images";
import { startOfDay } from "@/lib/schedule";
import { TIMEZONE } from "@/lib/time";

/** Admin-only reads for news automation and notifications (run under RLS). */

/** Midnight today in India, as a UTC timestamp. */
export const startOfTodayIST = () => `${new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date())}T00:00:00+05:30`;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** Null when the database is ready, otherwise the error. Most likely a migration has not been run yet. */
export async function getAutomationProblem() {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("automation_agents").select("name").limit(1);
  return error?.message ?? null;
}

type Result<T> = { data: T | null; error: { message: string } | null };
function rows<T>({ data, error }: Result<T[]>): T[] {
  if (error) throw new Error(`Could not load news automation: ${error.message}`);
  return data ?? [];
}

const CANDIDATE_LIST =
  "id, headline, status, reason, source_name, source_url, published_on, article_id, created_at, confidence, category:game_categories(name)" as const;

export async function getAutomationOverview() {
  const { supabase } = await requireAdmin();
  const today = startOfTodayIST();
  const [settings, latest, todayStories, drafted, pending, failedRuns, failedStories, review, researchRuns, images, usage] = await Promise.all([
    supabase.from("automation_settings").select("*").single(),
    supabase.from("automation_runs").select("*").in("task", ["research", "process"]).order("started_at", { ascending: false }).limit(6),
    supabase.from("news_candidates").select("status, verification").gte("created_at", today).limit(1000),
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).gte("drafted_at", today),
    supabase.from("news_articles").select("id", { count: "exact", head: true }).eq("status", "pending_approval").is("deleted_at", null),
    supabase.from("automation_runs").select("id", { count: "exact", head: true }).eq("status", "failed").in("task", ["research", "process"]).gte("started_at", today),
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).eq("status", "failed"),
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).eq("status", "needs_review"),
    supabase.from("automation_runs").select("id", { count: "exact", head: true }).eq("task", "research").gte("started_at", today),
    supabase.from("generated_images").select("id", { count: "exact", head: true }).in("status", ["ready", "approved"]).gte("created_at", today),
    getUsage(1),
  ]);
  if (settings.error) throw new Error(`Could not load settings: ${settings.error.message}`);
  const stories = rows(todayStories);
  const n = (s: CandidateStatus) => stories.filter((c) => c.status === s).length;
  const [{ count: queued }, { data: report }] = await Promise.all([
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).eq("status", "queued"),
    supabase.from("admin_notifications").select("title, body, created_at").eq("kind", "daily_report").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return {
    settings: settings.data,
    runs: rows(latest),
    queued: queued ?? 0,
    report,
    stats: {
      runs: researchRuns.count ?? 0,
      verified: stories.filter((c) => parseFactCheck(c.verification)?.ok).length,
      images: images.count ?? 0,
      researched: stories.length,
      generated: drafted.count ?? 0,
      awaiting: pending.count ?? 0,
      duplicates: n("duplicate"),
      failed: (failedRuns.count ?? 0) + (failedStories.count ?? 0),
    },
    verification: {
      confirmed: n("drafted"),
      waiting: n("queued") + n("processing"),
      review: review.count ?? 0,
      rejected: n("rejected"),
    },
    cost: { today: usage.today, month: usage.month },
  };
}

const num = z.coerce.number().catch(0);
const usageSchema = z.object({
  today: num,
  month: num,
  total: num,
  days: z.array(z.object({ day: z.string(), cost: num })),
  agents: z.array(z.object({ agent: z.string(), jobs: num, failed: num, cost: num, input: num, output: num, searches: num, images: num })),
  stories: z.array(z.object({ id: z.string(), headline: z.string(), status: z.string(), article_id: z.string().nullable(), cost: num })),
});

/** Usage and estimated cost of the last `days` days, added up by the database. */
export async function getUsage(days: number) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_automation_usage", { p_days: days });
  if (error) throw new Error(`Could not load the API usage: ${error.message}`);
  return usageSchema.parse(data);
}

export type AgentStatus = "active" | "idle" | "failed" | "paused";

/** Every agent with its status, its last job and its numbers of today. */
export async function listAgents() {
  const { supabase } = await requireAdmin();
  const [agentsRes, settings, usage] = await Promise.all([
    supabase.from("automation_agents").select("*"),
    supabase.from("automation_settings").select("enabled").single(),
    getUsage(1),
  ]);
  const agents = rows(agentsRes);
  const latest = await Promise.all(agents.map((a) => supabase.from("automation_steps").select("*").eq("agent", a.name).order("started_at", { ascending: false }).limit(1)));
  const on = settings.data?.enabled ?? false;
  const recent = (iso: string | null | undefined) => Boolean(iso && Date.now() - Date.parse(iso) < 15 * 60_000);
  return agents.map((a, i) => {
    const last = rows(latest[i])[0] ?? null;
    const alwaysOn = a.name === "scheduling" || a.name === "monitoring"; // these work inside the database
    const status: AgentStatus = !a.enabled
      ? "paused"
      : last?.status === "running" && recent(last.started_at)
        ? "active"
        : last?.status === "failed"
          ? "failed"
          : alwaysOn
            ? recent(a.last_seen_at)
              ? "active"
              : "idle"
            : on
              ? "idle"
              : "paused";
    return { ...a, status, last, today: usage.agents.find((u) => u.agent === a.name) ?? null };
  });
}

/** Stories that the verification agent has checked. */
export async function listReports() {
  const { supabase } = await requireAdmin();
  const found = rows(
    await supabase
      .from("news_candidates")
      .select("id, headline, status, reason, confidence, verification, article_id, updated_at, category:game_categories(name)")
      .not("verification", "is", null)
      .order("updated_at", { ascending: false })
      .limit(100),
  );
  return found.map((f) => ({ ...f, report: parseFactCheck(f.verification) }));
}

export type PictureState = "used" | "waiting" | "unused" | "failed";

export async function listPictures() {
  const { supabase } = await requireAdmin();
  const found = rows(
    await supabase
      .from("generated_images")
      .select("id, article_id, url, alt, info, license_note, status, error, approved_at, created_at, article:news_articles(title, status, featured_image, deleted_at)")
      .order("created_at", { ascending: false })
      .limit(200),
  );
  const isUsed = (p: (typeof found)[number]) => Boolean(p.url && p.article?.featured_image === p.url);
  // Pictures older than the one in the article were replaced, so they no longer wait for approval
  const usedSince = new Map(found.filter(isUsed).map((p) => [p.article_id, p.created_at]));
  return found.map((row) => {
    const { info, article, ...p } = row;
    const used = isUsed(row);
    const state: PictureState = p.status === "failed" ? "failed" : used ? "used" : p.status === "ready" && article && !article.deleted_at && p.created_at > (usedSince.get(p.article_id) ?? "") ? "waiting" : "unused";
    return { ...p, state, made: imageInfoSchema.partial().safeParse(info).data ?? null, article: article && !article.deleted_at ? { title: article.title, status: article.status } : null };
  });
}
export type Picture = Awaited<ReturnType<typeof listPictures>>[number];

/** Scheduled and published articles between two days (India time), and approved articles without a time. */
export async function getCalendar(from: string, until: string) {
  const { supabase } = await requireAdmin();
  const cols = "id, title, slug, status, scheduled_at, published_at, category:game_categories(name)" as const;
  const range = (column: "scheduled_at" | "published_at", status: "scheduled" | "published") =>
    supabase.from("news_articles").select(cols).eq("status", status).is("deleted_at", null).gte(column, startOfDay(from)).lt(column, startOfDay(until)).order(column).limit(500);
  const [scheduled, published, approved, settings, agent] = await Promise.all([
    range("scheduled_at", "scheduled"),
    range("published_at", "published"),
    supabase.from("news_articles").select(cols).eq("status", "approved").is("deleted_at", null).order("approved_at", { ascending: false }).limit(100),
    supabase.from("automation_settings").select("publish_slots").single(),
    supabase.from("automation_agents").select("enabled").eq("name", "scheduling").single(),
  ]);
  const view = (a: ReturnType<typeof rows<NonNullable<typeof approved.data>[number]>>[number]) => ({
    id: a.id,
    title: a.title,
    slug: a.slug,
    status: a.status,
    category: a.category?.name ?? "Gaming",
    at: a.status === "published" ? a.published_at : a.scheduled_at,
  });
  return {
    events: [...rows(scheduled), ...rows(published)].map(view),
    approved: rows(approved).map(view),
    slots: (settings.data?.publish_slots ?? ["10:00"]).map((s) => s.slice(0, 5)),
    schedulerOn: agent.data?.enabled ?? true,
  };
}
export type CalendarItem = Awaited<ReturnType<typeof getCalendar>>["approved"][number];

const seoSchema = z.object({
  keywords: z.array(z.object({ phrase: z.string(), reason: z.string() })).catch([]),
  internal_links: z.array(z.object({ path: z.string(), title: z.string(), reason: z.string() })).catch([]),
  notes: z.array(z.string()).catch([]),
});

/** What the agents did for one article: their jobs, the cost, the SEO suggestions. Null for other articles. */
export async function getArticleAutomation(articleId: string) {
  const { supabase } = await requireAdmin();
  const { data: story } = await supabase.from("news_candidates").select("id, seo, created_at, drafted_at").eq("article_id", articleId).limit(1).maybeSingle();
  if (!story) return null;
  const steps = rows(await supabase.from("automation_steps").select("*").eq("candidate_id", story.id).order("started_at").limit(100));
  return { id: story.id, found: story.created_at, drafted: story.drafted_at, steps, cost: steps.reduce((s, x) => s + x.cost_usd, 0), seo: seoSchema.safeParse(story.seo).data ?? null };
}

export async function listRuns(filter: { task?: "research" | "process"; failed?: boolean } = {}) {
  const { supabase } = await requireAdmin();
  let q = supabase.from("automation_runs").select("*").in("task", ["research", "process"]).order("started_at", { ascending: false }).limit(60);
  if (filter.task) q = q.eq("task", filter.task);
  if (filter.failed) q = q.eq("status", "failed").gte("started_at", daysAgo(14));
  return rows(await q);
}

export async function listCandidates(status?: CandidateStatus) {
  const { supabase } = await requireAdmin();
  let q = supabase.from("news_candidates").select(CANDIDATE_LIST).order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  return rows(await q);
}

export async function getCandidate(id: string) {
  const { supabase } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [story, steps] = await Promise.all([
    supabase.from("news_candidates").select("*, category:game_categories(name)").eq("id", id).maybeSingle(),
    supabase.from("automation_steps").select("*").eq("candidate_id", id).order("started_at", { ascending: false }).limit(50),
  ]);
  if (story.error) throw new Error(`Could not load the story: ${story.error.message}`);
  if (!story.data) return null;
  return { ...story.data, steps: rows(steps), factCheck: parseFactCheck(story.data.verification) };
}

/** Articles written by the news robot. */
export async function listRobotArticles(statuses?: ArticleStatus[]) {
  const { supabase } = await requireAdmin();
  const robots = rows(await supabase.from("profiles").select("id").eq("role", "automation"));
  return robots.length ? listAdminArticles({ statuses, authorIds: robots.map((r) => r.id) }) : [];
}

/** Scheduled articles whose time has passed: publishing them failed, or the database schedule is not running. */
export async function listLatePublishing() {
  const { supabase } = await requireAdmin();
  const late = rows(
    await supabase
      .from("news_articles")
      .select("id, title, slug, scheduled_at")
      .eq("status", "scheduled")
      .is("deleted_at", null)
      .lt("scheduled_at", new Date(Date.now() - 3 * 60_000).toISOString())
      .order("scheduled_at")
      .limit(50),
  );
  if (!late.length) return [];
  const log = rows(await supabase.from("publish_job_log").select("article_id, error, ran_at").eq("success", false).in("article_id", late.map((a) => a.id)).order("ran_at", { ascending: false }).limit(300));
  return late.map((a) => ({ ...a, error: log.find((l) => l.article_id === a.id)?.error ?? null, tries: log.filter((l) => l.article_id === a.id).length }));
}

/** Articles that were saved without a picture. */
export async function listMissingPictures() {
  const { supabase } = await requireAdmin();
  const found = rows(
    await supabase
      .from("news_candidates")
      .select("id, image_error, article_id, article:news_articles(title, deleted_at)")
      .not("image_error", "is", null)
      .order("updated_at", { ascending: false })
      .limit(50),
  );
  return found.flatMap((f) => (f.article_id && f.article && !f.article.deleted_at ? [{ articleId: f.article_id, title: f.article.title, error: f.image_error }] : []));
}

export async function hasMissingPicture(articleId: string) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("news_candidates").select("id").eq("article_id", articleId).not("image_error", "is", null).limit(1);
  return Boolean(data?.length);
}

export const LOG_PAGE = 50;

export async function listLogs(filter: { agent?: AgentName; status?: "running" | "ok" | "failed"; page: number }) {
  const { supabase } = await requireAdmin();
  const start = (filter.page - 1) * LOG_PAGE;
  let q = supabase
    .from("automation_steps")
    .select("*, candidate:news_candidates(headline), article:news_articles(title)")
    .order("started_at", { ascending: false })
    .range(start, start + LOG_PAGE); // one extra row shows whether there is a next page
  if (filter.agent) q = q.eq("agent", filter.agent);
  if (filter.status) q = q.eq("status", filter.status);
  const found = rows(await q);
  return { logs: found.slice(0, LOG_PAGE), more: found.length > LOG_PAGE };
}

export async function getAutomationSettings() {
  const { supabase } = await requireAdmin();
  const [settings, sources] = await Promise.all([
    supabase.from("automation_settings").select("*").single(),
    supabase.from("trusted_sources").select("id, name, domain, kind, is_active, feed_url").order("kind").order("name"),
  ]);
  if (settings.error) throw new Error(`Could not load settings: ${settings.error.message}`);
  return { settings: settings.data, sources: rows(sources) };
}

/** Never breaks the dashboard: returns 0 if the notifications table does not exist yet. */
export async function getUnreadNotificationCount() {
  const { supabase } = await requireAdmin();
  const { count } = await supabase.from("admin_notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

export async function listNotifications(limit = 100) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("admin_notifications")
    .select("id, kind, title, body, article_id, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  return { rows: data ?? [], error: error?.message ?? null };
}

const verificationSchema = z.object({
  ok: z.boolean().catch(false),
  confidence: z.number().nullable().catch(null),
  published_on: z.string().nullable().catch(null),
  sources: z.array(z.object({ name: z.string(), url: z.string(), kind: z.string() })).catch([]),
  conflicts: z.array(z.object({ point: z.string(), details: z.string(), main: z.boolean() })).catch([]),
  reason: z.string().catch(""),
  explanation: z.string().catch(""),
  facts: z.array(z.object({ claim: z.string(), quote: z.string(), source_url: z.string() })).catch([]),
  warnings: z.array(z.string()).catch([]),
});

function parseFactCheck(value: unknown) {
  const parsed = verificationSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
export type FactCheckData = NonNullable<ReturnType<typeof parseFactCheck>>;

/** The fact check behind an article written by the robot, or null for other articles. */
export async function getFactCheck(articleId: string) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("news_candidates").select("verification").eq("article_id", articleId).limit(1).maybeSingle();
  return parseFactCheck(data?.verification);
}
