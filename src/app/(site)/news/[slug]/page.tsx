import AdSlot from "@/components/ads/AdSlot";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ArticleView from "@/components/ArticleView";
import { getPublishedArticle, getPublishedArticles } from "@/lib/content";
import { articleMeta, rankRelated } from "@/lib/seo";

/** Addresses that did not exist at build time are rendered completely on the first visit, with a real 404 if missing. */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const items = await getPublishedArticles();
  // Cache Components needs at least one param at build time; unknown slugs render on demand.
  return items.length ? items.map((a) => ({ slug: a.slug })) : [{ slug: "welcome" }];
}

export async function generateMetadata({ params }: PageProps<"/news/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const a = await getPublishedArticle(slug);
  if (!a) return { title: "Article not found", robots: { index: false } };
  return articleMeta(a);
}

export default async function ArticlePage({ params }: PageProps<"/news/[slug]">) {
  const { slug } = await params;
  const [a, all] = await Promise.all([getPublishedArticle(slug), getPublishedArticles()]);
  if (!a) notFound();
  return (
    <>
      <ArticleView a={a} related={rankRelated(a, all, 3)} />
      <AdSlot place="footer" className="wrap" />
    </>
  );
}
