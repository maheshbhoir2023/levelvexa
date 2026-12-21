import "server-only";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import type { SocialStatus, SubscriberStatus } from "@/lib/database.types";
import { addDays, dayIST } from "@/lib/schedule";
import { auditArticles } from "@/lib/seo";
import { snapshotSchema } from "./facts";
import { getAdsense, getAnalytics, getSearch } from "./google";
import { contentSchema, type LetterArticle, type LetterProduct } from "./newsletter";

/** Data for the Growth Center. Every function checks the admin role; the database checks it again. */

const rows = <T,>(r: { data: T[] | null; error: { message: string } | null }): T[] => {
  if (r.error) throw new Error(`Could not load data: ${r.error.message}`);
  return r.data ?? [];
};
const one = <T,>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(`Could not load data: ${r.error.message}`);
  return r.data;
};

export async function getGrowthProblem() {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("growth_reports").select("id").limit(1);
  return error ? error.message || "table growth_reports not found" : null;
}

export const PERIODS = [7, 28, 90] as const;
export const readDays = (v: unknown) => PERIODS.find((d) => String(d) === v) ?? 28;

export async function getSettings() {
  const { supabase } = await requireAdmin();
  return one(await supabase.from("automation_settings").select("*").single())!;
}

/** Published articles, newest first. */
export async function listPublic() {
  const { supabase } = await requireAdmin();
  return rows(
    await supabase
      .from("news_articles")
      .select("id, title, slug, excerpt, featured_image, image_alt, published_at, category:game_categories(name, slug)")
      .eq("status", "published")
      .eq("approval_status", "approved")
      .is("deleted_at", null)
      .order("published_at", { ascending: false })
      .limit(500),
  );
}

/** Our own numbers of the period and of the same number of days before it. */
export async function getOwn(days: number) {
  const { supabase } = await requireAdmin();
  const today = dayIST(Date.now());
  const read = async (from: string, to: string) => snapshotSchema.parse(one(await supabase.rpc("growth_snapshot", { p_from: from, p_to: to })));
  const from = addDays(today, 1 - days);
  const [own, before] = await Promise.all([read(from, today), read(addDays(from, -days), addDays(from, -1))]);
  return { own, before, from, to: today };
}

export async function getGoogle(days: number) {
  const categories = new Map((await listPublic()).map((a) => [a.slug, a.category?.name ?? "Other"]));
  const [search, analytics, adsense] = await Promise.all([getSearch(days), getAnalytics(days, categories), getAdsense(days)]);
  return { search, analytics, adsense };
}

// ---- SEO --------------------------------------------------------------------------------
export async function getSeo(days: number) {
  const { supabase } = await requireAdmin();
  const [search, articles, checks, vitals] = await Promise.all([
    getSearch(days),
    supabase
      .from("news_articles")
      .select("id, title, slug, tags, article_type, seo_title, meta_description, featured_image, image_alt, content, published_at, updated_at, category:game_categories(slug)")
      .eq("status", "published")
      .eq("approval_status", "approved")
      .is("deleted_at", null)
      .order("published_at", { ascending: false })
      .limit(300),
    supabase.from("seo_index_checks").select("*"),
    supabase.rpc("growth_web_vitals", { p_days: 28 }),
  ]);
  const audits = auditArticles(
    rows(articles).map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      category: a.category?.slug ?? "",
      tags: a.tags,
      type: a.article_type,
      seoTitle: a.seo_title,
      metaDescription: a.meta_description,
      image: a.featured_image,
      imageAlt: a.image_alt,
      html: a.content,
      publishedAt: a.published_at ?? a.updated_at,
      updatedAt: a.updated_at,
    })),
    Date.now(),
  );
  return { search, audits, index: new Map(rows(checks).map((c) => [c.article_id, c])), vitals: rows(vitals) };
}

// ---- Social -----------------------------------------------------------------------------
const POST = "*, article:news_articles(id, title, slug, featured_image, image_alt)" as const;

export async function listPosts(filter: { status?: SocialStatus; from?: string; until?: string } = {}) {
  const { supabase } = await requireAdmin();
  let q = supabase.from("social_media_posts").select(POST).order("created_at", { ascending: false }).limit(200);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.from && filter.until)
    q = q.or(`and(scheduled_at.gte.${filter.from},scheduled_at.lt.${filter.until}),and(published_at.gte.${filter.from},published_at.lt.${filter.until})`);
  return rows(await q);
}
export type SocialPost = Awaited<ReturnType<typeof listPosts>>[number];

export async function getPost(id: string) {
  const { supabase } = await requireAdmin();
  if (!z.uuid().safeParse(id).success) return null;
  return one(await supabase.from("social_media_posts").select(POST).eq("id", id).maybeSingle());
}

export async function listAccounts() {
  const { supabase } = await requireAdmin();
  return rows(await supabase.from("social_media_accounts").select("*"));
}

/** Published articles that have no post yet. */
export async function listWithoutPosts() {
  const { supabase } = await requireAdmin();
  const [articles, posts] = await Promise.all([listPublic(), supabase.from("social_media_posts").select("article_id").neq("status", "rejected").limit(5000)]);
  const have = new Set(rows(posts).map((p) => p.article_id));
  return articles.filter((a) => !have.has(a.id)).slice(0, 50).map((a) => ({ id: a.id, title: a.title }));
}

export async function listCampaigns() {
  const { supabase } = await requireAdmin();
  return rows(await supabase.from("marketing_campaigns").select("*").order("created_at", { ascending: false }).limit(200));
}

// ---- Newsletter --------------------------------------------------------------------------
export async function listNewsletters() {
  const { supabase } = await requireAdmin();
  const [list, stats] = await Promise.all([
    supabase.from("newsletters").select("id, kind, issue_date, subject, status, scheduled_at, sent_at, error").order("issue_date", { ascending: false }).limit(60),
    supabase.rpc("admin_newsletter_stats"),
  ]);
  const by = new Map(rows(stats).map((s) => [s.newsletter_id, s]));
  return rows(list).map((n) => ({ ...n, stats: by.get(n.id) ?? null }));
}

/** Everything a newsletter can contain. Products come from the public store, so hidden ones never appear. */
export async function getLetterMaterial(): Promise<{ articles: LetterArticle[]; products: LetterProduct[] }> {
  const { supabase } = await requireAdmin();
  const [articles, products] = await Promise.all([
    listPublic(),
    supabase.from("store_products").select("id, slug, product_name, brand, store_name").order("product_name").limit(300),
  ]);
  return {
    articles: articles.map((a) => ({ id: a.id, slug: a.slug, title: a.title, excerpt: a.excerpt, category: a.category?.name ?? "Gaming", image: a.featured_image, imageAlt: a.image_alt })),
    products: rows(products).map((p) => ({ id: p.id, slug: p.slug, name: p.product_name, note: `${p.brand}, sold by ${p.store_name}` })),
  };
}

export async function getNewsletter(id: string) {
  const { supabase } = await requireAdmin();
  if (!z.uuid().safeParse(id).success) return null;
  const n = one(await supabase.from("newsletters").select("*").eq("id", id).maybeSingle());
  if (!n) return null;
  const [stats, audience] = await Promise.all([
    supabase.rpc("admin_newsletter_stats"),
    supabase.from("newsletter_subscribers").select("id", { count: "exact", head: true }).eq("status", "active").eq(n.kind, true),
  ]);
  return {
    ...n,
    content: contentSchema.catch({ intro: "", articles: [], releases: [], products: [] }).parse(n.content),
    stats: rows(stats).find((s) => s.newsletter_id === id) ?? null,
    audience: audience.count ?? 0,
  };
}

export const SUBSCRIBER_PAGE = 50;
export async function listSubscribers(filter: { status?: SubscriberStatus; q?: string; page: number }) {
  const { supabase } = await requireAdmin();
  let q = supabase
    .from("newsletter_subscribers")
    .select("id, email, status, weekly, daily, deals, source, consent_text, confirmed_at, unsubscribed_at, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((filter.page - 1) * SUBSCRIBER_PAGE, filter.page * SUBSCRIBER_PAGE - 1);
  if (filter.status) q = q.eq("status", filter.status);
  const text = filter.q?.trim().toLowerCase().replace(/[%_\\]/g, "\\$&");
  if (text) q = q.like("email", `%${text}%`);
  const r = await q;
  return { list: rows(r), total: r.count ?? 0 };
}

// ---- Ads, income, advice, logs -----------------------------------------------------------
export async function listPlacements() {
  const { supabase } = await requireAdmin();
  return rows(await supabase.from("advertisement_placements").select("*"));
}

export async function listIncome() {
  const { supabase } = await requireAdmin();
  return rows(await supabase.from("revenue_entries").select("*, campaign:marketing_campaigns(name)").order("received_on", { ascending: false }).limit(300));
}

export async function listAdvice() {
  const { supabase } = await requireAdmin();
  return rows(
    await supabase
      .from("growth_recommendations")
      .select("*, article:news_articles(id, title)")
      .in("status", ["new", "accepted"])
      .order("created_at", { ascending: false })
      .limit(100),
  );
}

export async function listGrowthReports() {
  const { supabase } = await requireAdmin();
  return rows(
    await supabase.from("growth_reports").select("id, kind, period_start, period_end, summary, created_at").order("period_end", { ascending: false }).order("created_at", { ascending: false }).limit(30),
  );
}

export async function listGrowthRuns(limit = 40) {
  const { supabase } = await requireAdmin();
  return rows(await supabase.from("automation_runs").select("*").in("task", ["growth", "social", "newsletter"]).order("started_at", { ascending: false }).limit(limit));
}

/** What waits for a decision of the admin. */
export async function getTodo() {
  const { supabase } = await requireAdmin();
  const head = { count: "exact", head: true } as const;
  const results = await Promise.all([
    supabase.from("social_media_posts").select("id", head).eq("status", "draft"),
    supabase.from("social_media_posts").select("id", head).eq("status", "approved"),
    supabase.from("social_media_posts").select("id", head).eq("status", "failed"),
    supabase.from("newsletters").select("id", head).eq("status", "draft"),
    supabase.from("growth_recommendations").select("id", head).eq("status", "new"),
  ]);
  const [drafts, approved, failed, letters, advice] = results.map((r) => r.count ?? 0);
  return { drafts, approved, failed, letters, advice };
}
