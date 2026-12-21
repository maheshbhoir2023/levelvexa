import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { site } from "@/data/site";
import type { Database, Json, NewsletterKind } from "@/lib/database.types";
import { sendMails } from "@/lib/email";
import { describeError } from "@/lib/news/claude";
import { newUsage } from "@/lib/news/cost";
import { emailAlerts } from "@/lib/news/notify";
import { step, type Ctx, type Trigger } from "@/lib/news/pipeline";
import { htmlToText } from "@/lib/sanitize";
import { addDays, addMonths, dayIST, startOfDay } from "@/lib/schedule";
import { shareImage, staleAfterDays } from "@/lib/seo";
import { createRobotClient } from "@/lib/supabase/robot";
import { istToUtcIso } from "@/lib/time";
import { adviseGrowth, reviewArticle, writeSocialPosts } from "./ai";
import { buildFacts, checkAdvice, reportSummary, searchOpportunities, snapshotSchema, type Fact } from "./facts";
import { getAdsense, getAnalytics, getSearch, inspectUrl, missingFor } from "./google";
import { personalize, unsubscribeHeaders } from "./newsletter";
import { publishPost, readMetrics } from "./publish";
import { checkAiPosts, templatePosts, type PostText, type SocialArticle } from "./social";

/**
 * Growth automation. It measures, reports and prepares drafts. Nothing leaves the website from here
 * except posts and newsletters that an admin approved; the database hands out only those.
 */

export type GrowthTask = "growth" | "social" | "newsletter";
type Db = SupabaseClient<Database>;
const DAY = 86_400_000;

function unwrap<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error || res.data == null) throw new Error(`${what}: ${res.error?.message ?? "no answer from the database"}`);
  return res.data;
}
const asJson = (v: unknown) => JSON.parse(JSON.stringify(v)) as Json;
const newCtx = (runId: string | null, ms = 240_000): Ctx => ({ usage: newUsage(), signal: AbortSignal.timeout(ms), runId });

/** Why AI may not work now, or null. */
export async function aiProblem(db: Db): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return "ANTHROPIC_API_KEY is not set.";
  const { data, error } = await db.rpc("automation_block_reason", { p_task: "growth" });
  return error ? error.message : data;
}

const ARTICLE = "id, title, slug, excerpt, content, tags, article_type, seo_title, meta_description, featured_image, image_alt, published_at, updated_at, category:game_categories(name, slug)" as const;
const publicArticles = (db: Db, limit = 300) =>
  db.from("news_articles").select(ARTICLE).eq("status", "published").eq("approval_status", "approved").is("deleted_at", null).order("published_at", { ascending: false }).limit(limit);
type ArticleRow = NonNullable<Awaited<ReturnType<typeof publicArticles>>["data"]>[number];

const forSocial = (a: ArticleRow): SocialArticle => ({
  title: a.title, excerpt: a.excerpt, text: htmlToText(a.content), category: a.category?.name ?? "Gaming", tags: a.tags, slug: a.slug, url: `${site.url}/news/${a.slug}`,
});

// ---------------------------------------------------------------------------
// Social drafts
// ---------------------------------------------------------------------------
export async function draftSocial(db: Db, articleId: string, runId: string | null, noAi: string | null): Promise<string> {
  const a = unwrap(await publicArticles(db, 1).eq("id", articleId).maybeSingle(), "This article is not published");
  const article = forSocial(a);
  const save = async (posts: PostText[], by: "ai" | "template") => unwrap(await db.rpc("social_add_drafts", { p_article_id: articleId, p_posts: asJson(posts), p_written_by: by }), "Could not save the posts");
  if (noAi) return `${await save(templatePosts(article), "template")} simple drafts prepared without AI. ${noAi}`;
  return step(db, newCtx(runId), "social", { articleId }, async (ctx) => {
    try {
      const { posts, replaced } = checkAiPosts(await writeSocialPosts(ctx, article), article);
      const n = await save(posts, "ai");
      const detail = `${n} drafts written${replaced.length ? `. Plain text used for ${replaced.join("; ")}` : ""}`;
      return { value: detail, detail };
    } catch (e) {
      // The queue is filled in any case; the reason is in the log
      const detail = `${await save(templatePosts(article), "template")} simple drafts, because AI did not work: ${describeError(e)}`;
      return { value: detail, detail };
    }
  });
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
type ReportKind = "daily" | "weekly" | "monthly";

/** The last finished period before today (India time). */
export function reportPeriod(kind: ReportKind, today: string): { start: string; end: string; days: number } {
  if (kind === "daily") return { start: addDays(today, -1), end: addDays(today, -1), days: 1 };
  if (kind === "weekly") {
    const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    return { start: addDays(today, -weekday - 7), end: addDays(today, -weekday - 1), days: 7 };
  }
  const start = addMonths(today, -1);
  const end = addDays(addMonths(today, 0), -1);
  return { start, end, days: Number(end.slice(8)) };
}

export async function snapshot(db: Db, from: string, to: string) {
  return snapshotSchema.parse(unwrap(await db.rpc("growth_snapshot", { p_from: from, p_to: to }), "Could not read the numbers"));
}

async function categoryMap(db: Db) {
  const { data } = await publicArticles(db, 1000);
  return new Map((data ?? []).map((a) => [a.slug, a.category?.name ?? "Other"]));
}

async function measure(db: Db, kind: ReportKind, today: string) {
  const { start, end, days } = reportPeriod(kind, today);
  const at = Date.parse(`${addDays(end, 1)}T12:00:00+05:30`); // the Google reports end on the last day of this period
  const [search, ga, ads, own, before] = await Promise.all([
    getSearch(days, true, at),
    categoryMap(db).then((m) => getAnalytics(days, m, true, at)),
    getAdsense(days, true, at),
    snapshot(db, start, end),
    snapshot(db, addDays(start, -days), addDays(start, -1)),
  ]);
  const facts = buildFacts({ search: search.data, ga: ga.data, own, before });
  if (ads.data) facts.push({ id: `F${facts.length + 1}`, label: "AdSense earnings, estimated by Google", value: `${ads.data.earnings.toFixed(2)} ${ads.data.currency}`, source: "AdSense" });
  const gaps = [["Search Console", search], ["Google Analytics", ga], ["AdSense", ads]] as const;
  const problems = gaps.flatMap(([name, r]) => (r.error === null ? [] : [`${name}: ${"missing" in r && r.missing ? "not connected" : r.error}`]));
  // Not connected is normal. A connection that fails is a problem of this run.
  const failures = gaps.flatMap(([name, r]) => (r.error !== null && !r.missing ? [`${name}: ${r.error}`] : []));
  const summary = reportSummary(facts, problems);
  unwrap({ data: true, error: (await db.rpc("growth_save_report", { p_kind: kind, p_start: start, p_end: end, p_data: asJson({ facts, own, before, search: search.data, ga: ga.data, ads: ads.data, problems }), p_summary: summary })).error }, "Could not save the report");
  return { start, end, facts, search: search.data, failures };
}

/** Asks Claude for advice and keeps only what the facts support. */
export async function advise(db: Db, runId: string | null, period: string, facts: Fact[]): Promise<string> {
  // Without readers, searches or clicks there is nothing to learn from
  if (facts.filter((f) => f.source !== "LevelVexa database" || /click|subscriber|commission/i.test(f.label)).length < 3) return "No AI advice: there are not enough measured numbers yet.";
  const [{ data: known }, { data: cats }] = await Promise.all([
    db.from("growth_recommendations").select("title").order("created_at", { ascending: false }).limit(40),
    db.from("game_categories").select("name").eq("is_active", true),
  ]);
  return step(db, newCtx(runId), "growth", {}, async (ctx) => {
    const list = await adviseGrowth(ctx, { period, facts, done: (known ?? []).map((k) => k.title), categories: (cats ?? []).map((c) => c.name) });
    const { kept, dropped } = checkAdvice(list, facts);
    let n = 0;
    for (const a of kept) {
      const { data } = await db.rpc("growth_add_recommendation", { p_area: a.area, p_title: a.title, p_detail: a.detail, p_evidence: asJson(a.evidence), p_source: "ai", p_article_id: null, p_fingerprint: `ai:${a.area}:${a.title.toLowerCase()}` });
      if (data) n++;
    }
    const detail = `${n} new ${n === 1 ? "piece" : "pieces"} of advice${dropped ? `, ${dropped} left out because the numbers did not support them` : ""}`;
    return { value: detail, detail };
  });
}

// ---------------------------------------------------------------------------
// SEO monitoring
// ---------------------------------------------------------------------------
async function watchSeo(db: Db, search: Awaited<ReturnType<typeof getSearch>>["data"]) {
  const articles = unwrap(await publicArticles(db, 500), "Could not load the articles");
  const bySlug = new Map(articles.map((a) => [`/news/${a.slug}`, a.id]));
  const done: string[] = [];
  const add = async (prefix: string, list: { title: string; detail: string; evidence: unknown; fingerprint: string; article: string | null }[]) => {
    for (const r of list)
      await db.rpc("growth_add_recommendation", { p_area: "seo", p_title: r.title, p_detail: r.detail, p_evidence: asJson(r.evidence), p_source: "rule", p_article_id: r.article, p_fingerprint: r.fingerprint });
    await db.rpc("growth_close_solved", { p_prefix: prefix, p_open: list.map((r) => r.fingerprint) });
  };

  const now = Date.now();
  const old = articles
    .map((a) => ({ a, age: Math.floor((now - Date.parse(a.updated_at)) / DAY) }))
    .filter((x) => x.age > staleAfterDays(x.a.article_type))
    .slice(0, 20);
  await add("old:", old.map(({ a, age }) => ({
    title: `Check if it is still right: ${a.title}`.slice(0, 200), article: a.id, fingerprint: `old:${a.id}:${a.updated_at.slice(0, 10)}`,
    detail: "This article was not changed for a long time. Use Review with AI in the SEO Dashboard to look for newer confirmed information. Update it only if there is something new; do not change the date alone.",
    evidence: [{ label: "Days since the last change", value: String(age), source: "LevelVexa database" }],
  })));
  if (search) await add("gsc:", searchOpportunities(search).map((o) => ({ ...o, article: o.path ? (bySlug.get(o.path) ?? null) : null })));

  if (!missingFor.search().length && articles.length) {
    const checks = unwrap(await db.from("seo_index_checks").select("article_id, checked_at"), "Could not load the index checks");
    const last = new Map(checks.map((c) => [c.article_id, Date.parse(c.checked_at)]));
    const next = articles.filter((a) => (last.get(a.id) ?? 0) < now - 6 * DAY).sort((a, b) => (last.get(a.id) ?? 0) - (last.get(b.id) ?? 0)).slice(0, 15);
    for (const a of next) {
      const r = await inspectUrl(`/news/${a.slug}`);
      await db.rpc("growth_save_index", { p_article_id: a.id, p_verdict: r.verdict, p_coverage: r.coverage, p_crawled: r.crawled });
    }
    if (next.length) done.push(`index status of ${next.length} pages checked`);
  }
  return done;
}

/** "Review with AI" in the SEO Dashboard, started by an admin. */
export async function reviewWithAi(db: Db, articleId: string, issues: string[], pages: { path: string; title: string }[]) {
  const a = unwrap(await publicArticles(db, 1).eq("id", articleId).maybeSingle(), "This article is not published");
  const problem = await aiProblem(db);
  if (problem) throw new Error(problem);
  const age = Date.now() - Date.parse(a.published_at ?? a.updated_at);
  const [search, sources] = await Promise.all([
    getSearch(28),
    age > 30 * DAY ? db.from("trusted_sources").select("name, domain, kind").eq("is_active", true) : null, // new articles need no update search
  ]);
  const path = `/news/${a.slug}`;
  const own = search.data?.pages.find((p) => p.key === path);
  return step(db, newCtx(null), "seo", { articleId }, async (ctx) => {
    const r = await reviewArticle(ctx, {
      today: new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }).format(new Date()),
      article: { title: a.title, seoTitle: a.seo_title, metaDescription: a.meta_description, text: htmlToText(a.content), published: dayIST(a.published_at ?? a.updated_at) },
      issues, queries: (search.data?.queries ?? []).slice(0, 25).map((q) => q.key), pages, trusted: sources?.data?.length ? sources.data : null,
    });
    const base = own ? [{ label: "Clicks and impressions in Google (28 days)", value: `${own.clicks} / ${own.impressions}`, source: "Search Console" }] : [];
    let n = 0;
    const add = async (title: string, detail: string, evidence: unknown[]) => {
      const { data } = await db.rpc("growth_add_recommendation", { p_area: "seo", p_title: title, p_detail: detail, p_evidence: asJson(evidence), p_source: "ai", p_article_id: a.id, p_fingerprint: `review:${a.id}:${title.toLowerCase()}` });
      if (data) n++;
    };
    for (const s of r.suggestions) await add(s.title, s.detail, [{ label: "Reviewed article", value: a.title, source: "LevelVexa database" }, ...issues.slice(0, 5).map((i) => ({ label: "Check result", value: i, source: "LevelVexa database" })), ...base]);
    for (const u of r.updates) await add(`New information: ${u.fact}`.slice(0, 200), `${u.fact}\n\nCheck the source yourself before you change the article.`, [{ label: `Quote from ${u.source}`, value: u.quote, source: u.url }]);
    const detail = n ? `${n} suggestions saved, ${r.updates.length} with newer information` : "No improvement needed";
    return { value: detail, detail };
  });
}

// ---------------------------------------------------------------------------
// Newsletter drafts
// ---------------------------------------------------------------------------
export async function draftNewsletter(db: Db, kind: NewsletterKind, issueDate: string, time: string, views: Map<string, number>): Promise<string | null> {
  const since = startOfDay(addDays(issueDate, kind === "weekly" ? -7 : -1));
  const recent = unwrap(await publicArticles(db, 100).gte("published_at", since), "Could not load the articles");
  if (!recent.length) return null; // no news, no email
  const ranked = recent.map((a, i) => ({ a, i, v: views.get(`/news/${a.slug}`) ?? 0 })).sort((x, y) => y.v - x.v || x.i - y.i).map((x) => x.a);
  const picks = ranked.slice(0, kind === "weekly" ? 8 : 5);
  const { data: deals } = kind === "weekly" ? await db.from("store_products").select("id, discount_percentage, availability_status").gt("discount_percentage", 0).order("discount_percentage", { ascending: false }).limit(3) : { data: [] };
  const content = {
    intro: kind === "weekly" ? "Hello! Here are the gaming stories our readers should not miss this week." : "Hello! Here is the gaming news of today.",
    articles: picks.map((a) => a.id),
    releases: [], // only an admin enters release dates, each with its official source
    products: (deals ?? []).filter((d) => d.availability_status !== "out_of_stock").map((d) => d.id),
  };
  const subject = `${kind === "weekly" ? "Gaming Weekly" : "Today in gaming"}: ${picks[0].title}`.slice(0, 150);
  return unwrapNullable(await db.rpc("newsletter_add_draft", { p_kind: kind, p_issue_date: issueDate, p_subject: subject, p_preheader: picks.slice(1, 3).map((a) => a.title).join(" | ").slice(0, 200), p_content: asJson(content), p_scheduled_at: istToUtcIso(issueDate, time.slice(0, 5)) }));
}
function unwrapNullable<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Could not save the newsletter: ${res.error.message}`);
  return res.data;
}

// ---------------------------------------------------------------------------
// The daily job. Every part can run again without doing anything twice.
// ---------------------------------------------------------------------------
async function daily(db: Db, runId: string) {
  const today = dayIST(Date.now());
  const s = unwrap(await db.from("automation_settings").select("*").single(), "Could not load the settings");
  const noAi = await aiProblem(db);
  const done: string[] = [];
  const failed: string[] = [];
  const part = async (name: string, work: () => Promise<string | string[] | null | void>) => {
    try {
      const r = await work();
      if (r?.length) done.push(...[r].flat());
    } catch (e) {
      failed.push(`${name}: ${describeError(e)}`);
    }
  };

  await part("Clean-up", async () => {
    const { error } = await db.rpc("growth_cleanup");
    if (error) throw new Error(error.message);
  });

  if (s.social_drafts)
    await part("Social drafts", async () => {
      const recent = unwrap(await publicArticles(db, 30).gte("published_at", new Date(Date.now() - 3 * DAY).toISOString()), "Could not load the articles");
      if (!recent.length) return;
      const have = new Set(unwrap(await db.from("social_media_posts").select("article_id").in("article_id", recent.map((a) => a.id)), "Could not load the posts").map((p) => p.article_id));
      const open = recent.filter((a) => !have.has(a.id)).slice(0, 10);
      for (const a of open) await draftSocial(db, a.id, runId, noAi);
      return open.length ? `Social drafts for ${open.length} articles` : null;
    });

  let views = new Map<string, number>();
  await part("Daily report", async () => {
    const r = await measure(db, "daily", today);
    failed.push(...r.failures);
    return `Daily report for ${r.start}`;
  });
  const month = await getSearch(28);
  await part("SEO monitoring", () => watchSeo(db, month.data));

  await part("Social numbers", async () => {
    const posts = unwrap(
      await db.from("social_media_posts").select("id, platform, external_id, metrics_at").eq("status", "published").eq("published_via", "api").gte("published_at", new Date(Date.now() - 30 * DAY).toISOString()).limit(60),
      "Could not load the posts",
    ).filter((p) => p.external_id && (!p.metrics_at || Date.parse(p.metrics_at) < Date.now() - 20 * 3_600_000));
    let n = 0;
    for (const p of posts) {
      const m = await readMetrics(p.platform, p.external_id!).catch(() => null); // a deleted post must not stop the others
      if (m && Object.values(m).some((v) => v !== undefined)) {
        await db.rpc("social_save_metrics", { p_id: p.id, p_metrics: asJson(m) });
        n++;
      }
    }
    return n ? `Reactions of ${n} posts updated` : null;
  });

  for (const kind of ["weekly", "monthly"] as const)
    await part(kind === "weekly" ? "Weekly report" : "Monthly report", async () => {
      const { start } = reportPeriod(kind, today);
      const known = unwrap(await db.from("growth_reports").select("id").eq("kind", kind).eq("period_start", start), "Could not load the reports");
      if (known.length) return;
      const r = await measure(db, kind, today);
      failed.push(...r.failures);
      const advice = noAi ? `No AI advice. ${noAi}` : await advise(db, runId, `${r.start} to ${r.end}`, r.facts);
      return [`${kind === "weekly" ? "Weekly" : "Monthly"} report`, advice];
    });

  if (s.newsletter_drafts)
    await part("Newsletter", async () => {
      const ga = await getAnalytics(7, new Map());
      views = new Map((ga.data?.pages ?? []).map((p) => [p.path, p.views]));
      const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() || 7;
      const out: string[] = [];
      const issue = [today, addDays(today, 1)].find((d) => weekday(d) === s.newsletter_weekday); // the draft is ready one day before
      if (issue && (await draftNewsletter(db, "weekly", issue, s.newsletter_time, views))) out.push(`Weekly newsletter prepared for ${issue}`);
      const { subscribers } = await snapshot(db, today, today);
      if (subscribers.daily && (await draftNewsletter(db, "daily", today, s.newsletter_time, views))) out.push("Daily digest prepared");
      return out;
    });

  return { done, failed: [...new Set(failed)] };
}

// ---------------------------------------------------------------------------
// Publishing of approved posts, sending of approved newsletters
// ---------------------------------------------------------------------------
async function publishApproved(db: Db, left: () => number) {
  let ok = 0;
  const errors: string[] = [];
  while (left() > 90_000) {
    const { data, error } = await db.rpc("social_claim");
    if (error) throw new Error(error.message);
    const p = data?.[0];
    if (!p) break;
    const size = p.platform === "instagram" ? "square" : p.platform === "pinterest" ? "tall" : "wide";
    const r = await publishPost({ ...p, image: p.featured_image ? `${site.url}${shareImage(p.slug, size)}` : null, imageAlt: p.image_alt ?? "" });
    const saved = await db.rpc("social_finish", {
      p_id: p.id, p_outcome: r.outcome, p_external_id: r.outcome === "published" ? r.id : null, p_external_url: r.outcome === "published" ? r.url : null, p_error: r.outcome === "published" ? null : r.error,
    });
    if (saved.error) throw new Error(`Could not save the result of a ${p.platform} post: ${saved.error.message}`);
    if (r.outcome === "published") ok++;
    else errors.push(`${p.platform}: ${r.error}`);
  }
  return { done: [`${ok} posts published`], failed: errors };
}

const batchSchema = z.object({
  newsletter_id: z.string(), kind: z.enum(["weekly", "daily"]), subject: z.string(), html: z.string(), text: z.string(), batch_id: z.string(),
  recipients: z.array(z.object({ id: z.string(), email: z.string(), token: z.string(), deals: z.boolean() })).nullable(),
});

async function sendApproved(db: Db, left: () => number) {
  let ok = 0;
  const errors: string[] = [];
  while (left() > 60_000) {
    const { data, error } = await db.rpc("newsletter_claim_batch", { p_limit: 100 });
    if (error) throw new Error(error.message);
    if (!data) break;
    const b = batchSchema.parse(data);
    const people = b.recipients ?? [];
    const r = await sendMails(
      people.map((p) => {
        const reader = { token: p.token, deals: p.deals, newsletterId: b.newsletter_id };
        return { to: p.email, subject: b.subject, html: personalize(b.html, reader), text: personalize(b.text, reader), headers: unsubscribeHeaders(reader), tags: { newsletter: b.newsletter_id, subscriber: p.id } };
      }),
      `newsletter-${b.batch_id}`,
    );
    const ids = r.outcome === "sent" ? Object.fromEntries(people.map((p, i) => [p.id, r.ids[i] ?? ""])) : {};
    const saved = await db.rpc("newsletter_finish_batch", { p_batch: b.batch_id, p_outcome: r.outcome, p_ids: ids, p_error: r.outcome === "sent" ? null : r.error });
    if (saved.error) throw new Error(`Could not save the sending result: ${saved.error.message}`);
    if (r.outcome === "sent") ok += people.length;
    else errors.push(r.error);
    await new Promise((x) => setTimeout(x, 250)); // the service allows 10 calls a second
  }
  return { done: [`${ok} emails sent`], failed: errors };
}

/** One run of a growth task, with a log entry. Called by the schedule or by an admin button. */
export async function runGrowth(task: GrowthTask, trigger: Trigger) {
  const deadline = Date.now() + (process.env.VERCEL ? 280_000 : 14 * 60_000);
  const left = () => deadline - Date.now();
  try {
    const db = await createRobotClient();
    const { data: runId, error } = await db.rpc("growth_start_run", { p_task: task, p_trigger: trigger });
    if (error) throw new Error(error.message);
    if (!runId) return;
    let done: string[] = [];
    let failed: string[] = [];
    try {
      ({ done, failed } = await (task === "growth" ? daily(db, runId) : task === "social" ? publishApproved(db, left) : sendApproved(db, left)));
    } catch (e) {
      failed = [describeError(e)];
    }
    const { data: steps } = await db.from("automation_steps").select("input_tokens, output_tokens, web_searches").eq("run_id", runId);
    const sum = (k: "input_tokens" | "output_tokens" | "web_searches") => (steps ?? []).reduce((n, x) => n + x[k], 0);
    await db.rpc("automation_finish_run", {
      p_id: runId, p_ok: !failed.length, p_summary: done.join(". ") || "Nothing to do", p_error: failed.join("\n") || null,
      p_input_tokens: sum("input_tokens"), p_output_tokens: sum("output_tokens"), p_web_searches: sum("web_searches"),
    });
    await emailAlerts(db);
  } catch (e) {
    console.error("[growth] stopped:", e instanceof Error ? e.message : e);
  }
}
