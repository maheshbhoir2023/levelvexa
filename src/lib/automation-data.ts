import "server-only";
import { z } from "zod";
import { listAdminArticles } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";
import type { AgentName, ArticleStatus, CandidateStatus } from "@/lib/database.types";
import { estimateClaudeCost } from "@/lib/news/cost";
import { TIMEZONE } from "@/lib/time";

/** Admin-only reads for news automation and notifications (run under RLS). */

/** Midnight today in India, as a UTC timestamp. */
export const startOfTodayIST = () => `${new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date())}T00:00:00+05:30`;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** Null when the database is ready, otherwise the error. Most likely a migration has not been run yet. */
export async function getAutomationProblem() {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("automation_steps").select("id").limit(1);
  return error?.message ?? null;
}

type Result<T> = { data: T | null; error: { message: string } | null };
function rows<T>({ data, error }: Result<T[]>): T[] {
  if (error) throw new Error(`Could not load news automation: ${error.message}`);
  return data ?? [];
}

const CANDIDATE_LIST =
  "id, headline, status, reason, source_name, source_url, published_on, article_id, created_at, category:game_categories(name)" as const;

export async function getAutomationOverview() {
  const { supabase } = await requireAdmin();
  const today = startOfTodayIST();
  const [settings, latest, todayStories, drafted, pending, failedRuns, failedStories, review, month] = await Promise.all([
    supabase.from("automation_settings").select("enabled, daily_limit").single(),
    supabase.from("automation_runs").select("*").order("started_at", { ascending: false }).limit(6),
    supabase.from("news_candidates").select("status, verification").gte("created_at", today).limit(1000),
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).gte("drafted_at", today),
    supabase.from("news_articles").select("id", { count: "exact", head: true }).eq("status", "pending_approval").is("deleted_at", null),
    supabase.from("automation_runs").select("id", { count: "exact", head: true }).eq("status", "failed").gte("started_at", today),
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).eq("status", "failed"),
    supabase.from("news_candidates").select("id", { count: "exact", head: true }).eq("status", "needs_review"),
    supabase.from("automation_runs").select("input_tokens, output_tokens, web_searches").gte("started_at", daysAgo(30)).limit(1000),
  ]);
  if (settings.error) throw new Error(`Could not load settings: ${settings.error.message}`);
  const stories = rows(todayStories);
  const n = (s: CandidateStatus) => stories.filter((c) => c.status === s).length;
  const { count: queued } = await supabase.from("news_candidates").select("id", { count: "exact", head: true }).eq("status", "queued");
  return {
    settings: settings.data,
    runs: rows(latest),
    queued: queued ?? 0,
    stats: {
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
    monthCost: estimateClaudeCost(
      rows(month).reduce(
        (s, r) => ({ input_tokens: s.input_tokens + r.input_tokens, output_tokens: s.output_tokens + r.output_tokens, web_searches: s.web_searches + r.web_searches }),
        { input_tokens: 0, output_tokens: 0, web_searches: 0 },
      ),
    ),
  };
}

export async function listRuns(filter: { task?: "research" | "process"; failed?: boolean } = {}) {
  const { supabase } = await requireAdmin();
  let q = supabase.from("automation_runs").select("*").order("started_at", { ascending: false }).limit(60);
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
    supabase.from("automation_settings").select("enabled, daily_limit").single(),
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
