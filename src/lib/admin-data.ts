import type { ArticleStatus } from "@/lib/database.types";
import { requireAdmin } from "@/lib/auth";

/** Admin-only reads. Each call re-verifies the admin and runs under RLS with their session. */

export type AdminListFilter = { statuses?: ArticleStatus[]; trash?: boolean; authorIds?: string[] };

export type AdminArticleRow = {
  id: string;
  title: string;
  slug: string;
  status: ArticleStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  scheduled_at: string | null;
  published_at: string | null;
  deleted_at: string | null;
  category: string;
  author: string;
};

export async function listAdminArticles(filter: AdminListFilter = {}): Promise<AdminArticleRow[]> {
  const { supabase } = await requireAdmin();
  let q = supabase
    .from("news_articles")
    .select(
      "id, title, slug, status, rejection_reason, created_at, updated_at, scheduled_at, published_at, deleted_at, category:game_categories(name), author:profiles!news_articles_author_id_fkey(display_name, email)",
    )
    .order("updated_at", { ascending: false })
    .limit(500);
  q = filter.trash ? q.not("deleted_at", "is", null) : q.is("deleted_at", null);
  if (filter.statuses?.length) q = q.in("status", filter.statuses);
  if (filter.authorIds) q = q.in("author_id", filter.authorIds);

  const { data, error } = await q;
  if (error) throw new Error(`Could not load articles: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    status: r.status,
    rejection_reason: r.rejection_reason,
    created_at: r.created_at,
    updated_at: r.updated_at,
    scheduled_at: r.scheduled_at,
    published_at: r.published_at,
    deleted_at: r.deleted_at,
    category: r.category?.name ?? "—",
    author: r.author?.display_name || r.author?.email?.split("@")[0] || "—",
  }));
}

export async function getStatusCounts() {
  const { supabase } = await requireAdmin();
  const count = async (status?: ArticleStatus) => {
    let q = supabase.from("news_articles").select("id", { count: "exact", head: true }).is("deleted_at", null);
    if (status) q = q.eq("status", status);
    const { count: n, error } = await q;
    if (error) throw new Error(`Could not count articles: ${error.message}`);
    return n ?? 0;
  };
  const [total, draft, rejected, pending, approved, published, scheduled] = await Promise.all([
    count(),
    count("draft"),
    count("rejected"),
    count("pending_approval"),
    count("approved"),
    count("published"),
    count("scheduled"),
  ]);
  return { total, draft, rejected, pending, approved, published, scheduled };
}

export async function getAdminArticle(id: string) {
  const { supabase } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase
    .from("news_articles")
    .select(
      "*, category:game_categories(id, name, slug), author:profiles!news_articles_author_id_fkey(display_name, email), approver:profiles!news_articles_approved_by_fkey(display_name, email), article_sources(id, source_name, source_url, created_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load article: ${error.message}`);
  return data;
}

export async function getRevisions(articleId: string) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("article_revisions")
    .select("id, revision_note, created_at, previous_title, previous_content, editor:profiles(display_name, email)")
    .eq("article_id", articleId)
    .order("created_at", { ascending: false })
    .limit(100);
  return data ?? [];
}

export async function getPublishLog(articleId?: string, limit = 10) {
  const { supabase } = await requireAdmin();
  let q = supabase
    .from("publish_job_log")
    .select("id, ran_at, success, error, trigger_source, article:news_articles(id, title)")
    .order("ran_at", { ascending: false })
    .limit(limit);
  if (articleId) q = q.eq("article_id", articleId);
  const { data } = await q;
  return data ?? [];
}

export async function listCategories({ includeInactive = true } = {}) {
  const { supabase } = await requireAdmin();
  let q = supabase.from("game_categories").select("*, news_articles(count)").order("name");
  if (!includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load categories: ${error.message}`);
  return (data ?? []).map(({ news_articles, ...c }) => ({ ...c, articleCount: news_articles?.[0]?.count ?? 0 }));
}

export async function getRecentActivity(limit = 8) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("article_revisions")
    .select("id, revision_note, created_at, article:news_articles(id, title), editor:profiles(display_name, email)")
    .order("created_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}
