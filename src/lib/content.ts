import { cacheLife, cacheTag } from "next/cache";
import { type Article, demoArticles } from "@/data/articles";
import { getGame } from "@/data/games";
import type { PublishedArticle } from "@/lib/database.types";
import { isSupabaseConfigured } from "@/lib/env";
import { sanitizeArticleHtml } from "@/lib/sanitize";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/**
 * Public content. Reads ONLY the `published_articles` view with the anonymous key, so
 * drafts, pending, rejected, deleted and future-scheduled articles can never appear here
 * (the database enforces that, not this code).
 *
 * Cached for about a minute ("minutes" profile) and tagged "articles": dashboard actions
 * refresh the cache immediately; articles published by the scheduler appear within ~1 minute.
 */
export const ARTICLES_TAG = "articles";

const showDemo = () => process.env.SHOW_DEMO_CONTENT !== "false";

function artFor(slug: string) {
  const game = getGame(slug);
  if (game) return game.art;
  const hue = [...slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return { variant: "grid" as const, hue };
}

function toArticle(r: Partial<PublishedArticle> & Pick<PublishedArticle, "slug" | "title" | "category_slug">): Article {
  return {
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt ?? "",
    category: r.category_slug,
    categoryName: r.category_name,
    type: r.article_type ?? "news",
    author: r.author_name ?? "LevelVexa Desk",
    date: r.published_at ?? "",
    updatedAt: r.updated_at,
    body: [],
    html: r.content ? sanitizeArticleHtml(r.content) : undefined,
    image: r.featured_image ?? null,
    imageAlt: r.image_alt,
    readMinutes: r.reading_minutes,
    tags: r.tags,
    seoTitle: r.seo_title,
    metaDescription: r.meta_description,
    sources: [],
    art: artFor(r.category_slug),
    status: "approved",
  };
}

const LIST_COLUMNS =
  "id, title, slug, excerpt, featured_image, article_type, published_at, updated_at, category_slug, category_name, author_name, reading_minutes, tags";

/** Published articles for lists (no article body), newest first. */
export async function getPublishedArticles(): Promise<Article[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(ARTICLES_TAG);

  if (isSupabaseConfigured) {
    const { data, error } = await createSupabasePublicClient()
      .from("published_articles")
      .select(LIST_COLUMNS)
      .order("published_at", { ascending: false })
      .limit(300);
    if (error) console.error("[content] failed to load published articles:", error.message);
    if (data?.length) return data.map(toArticle);
  }
  return showDemo() ? demoArticles : [];
}

/** One published article with its sanitized body and sources. */
export async function getPublishedArticle(slug: string): Promise<Article | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(ARTICLES_TAG);

  if (isSupabaseConfigured) {
    const db = createSupabasePublicClient();
    const { data, error } = await db.from("published_articles").select("*").eq("slug", slug).maybeSingle();
    if (error) console.error("[content] failed to load article:", error.message);
    if (data) {
      const { data: sources } = await db
        .from("article_sources")
        .select("source_name, source_url")
        .eq("article_id", data.id)
        .order("created_at");
      return { ...toArticle(data), sources: (sources ?? []).map((s) => ({ label: s.source_name, url: s.source_url })) };
    }
  }
  if (!showDemo()) return null;
  // Demo articles are only served while there is no real content.
  const list = await getPublishedArticles();
  return list.find((a) => a.isDemo && a.slug === slug) ?? null;
}

/** Lightweight cards for client components (keeps page payloads small). */
export function toCards(items: Article[]): Article[] {
  return items.map((a) => ({ ...a, body: [], html: undefined }));
}
