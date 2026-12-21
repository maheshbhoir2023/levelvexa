import type { Metadata } from "next";
import type { Article } from "@/data/articles";
import { site } from "@/data/site";

/** Search and sharing data for public pages, and the checks behind the SEO dashboard. No secrets, no network. */

const abs = (path: string) => (/^https?:/.test(path) ? path : `${site.url}${path}`);
export const DEFAULT_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: `${site.name}: ${site.tagline}` };

/** Title, description, canonical address, Open Graph and X card of one page. */
export function pageMeta(p: { title: string; description: string; path: string; image?: { url: string; width?: number; height?: number; alt?: string } }): Metadata {
  const image = p.image ?? DEFAULT_IMAGE;
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: p.path },
    openGraph: { type: "website", siteName: site.name, title: p.title, description: p.description, url: p.path, images: [image] },
    twitter: { card: "summary_large_image", title: p.title, description: p.description, images: [{ url: image.url, alt: image.alt }] },
  };
}

/** JPEG version of the article picture for social networks (see src/app/media). */
export const shareImage = (slug: string, size: "wide" | "square" | "tall" = "wide") => `/media/${size}/${slug}.jpg`;

export function articleMeta(a: Article): Metadata {
  const title = a.seoTitle || a.title;
  const description = a.metaDescription || a.excerpt;
  const alt = a.imageAlt || a.title;
  const image = a.image ? { url: shareImage(a.slug), width: 1200, height: 630, alt } : DEFAULT_IMAGE;
  const base = pageMeta({ title, description, path: `/news/${a.slug}`, image });
  return {
    ...base,
    robots: a.isDemo ? { index: false } : { "max-image-preview": "large" },
    keywords: undefined, // search engines ignore it, and it invites stuffing
    openGraph: { ...base.openGraph, type: "article", publishedTime: a.date, modifiedTime: a.updatedAt ?? a.date, authors: [a.author], tags: a.tags } as Metadata["openGraph"],
  };
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------
export type Crumb = { name: string; path: string };

export const organizationLd = {
  "@type": "Organization",
  "@id": `${site.url}/#organization`,
  name: site.name,
  url: site.url,
  logo: { "@type": "ImageObject", url: `${site.url}/logo.png`, width: 512, height: 512 },
};

/** For the home page. `profiles` are the official social accounts entered by the admin. */
export const homeLd = (profiles: string[]) => ({
  "@context": "https://schema.org",
  "@graph": [
    { ...organizationLd, description: site.description, ...(profiles.length ? { sameAs: profiles } : {}) },
    { "@type": "WebSite", "@id": `${site.url}/#website`, name: site.name, url: site.url, inLanguage: "en", publisher: { "@id": `${site.url}/#organization` } },
  ],
});

export const breadcrumbLd = (crumbs: Crumb[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
});

const ARTICLE_TYPE = { news: "NewsArticle", esports: "NewsArticle", guide: "Article", review: "Article" } as const;

export const articleLd = (a: Article) => ({
  "@context": "https://schema.org",
  "@type": ARTICLE_TYPE[a.type],
  headline: a.title.slice(0, 110),
  description: a.metaDescription || a.excerpt,
  datePublished: a.date,
  dateModified: a.updatedAt ?? a.date,
  inLanguage: "en",
  ...(a.image ? { image: [abs(shareImage(a.slug)), abs(shareImage(a.slug, "square"))] } : {}),
  ...(a.categoryName ? { articleSection: a.categoryName } : {}),
  ...(a.tags?.length ? { keywords: a.tags.join(", ") } : {}),
  author: /desk$/i.test(a.author) ? { "@type": "Organization", name: a.author, url: site.url } : { "@type": "Person", name: a.author },
  publisher: organizationLd,
  mainEntityOfPage: abs(`/news/${a.slug}`),
});

/** Safe inside a <script> element. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

// ---------------------------------------------------------------------------
// Related articles and internal links
// ---------------------------------------------------------------------------
type Linkable = { slug: string; title: string; category: string; tags?: string[]; type?: string };
const STOP = new Set("the and for with from this that what your you are how why new more into its all best guide guides news update updates game games gaming".split(" "));
export const tokens = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w)));

export function relatedness(a: Linkable, b: Linkable): number {
  const tagsA = new Set((a.tags ?? []).map((t) => t.toLowerCase()));
  const shared = (b.tags ?? []).filter((t) => tagsA.has(t.toLowerCase())).length;
  const words = tokens(a.title);
  const common = [...tokens(b.title)].filter((w) => words.has(w)).length;
  return shared * 3 + common * 2 + (a.category === b.category ? 3 : 0) + (a.type && a.type === b.type ? 1 : 0);
}

/** Best matches first; with the same score the newer article wins (the pool is sorted by date). */
export function rankRelated<T extends Linkable>(a: Linkable, pool: T[], n: number, min = 0): T[] {
  return pool
    .filter((b) => b.slug !== a.slug)
    .map((b, i) => ({ b, i, score: relatedness(a, b) }))
    .filter((x) => x.score >= min)
    .sort((x, y) => y.score - x.score || x.i - y.i)
    .slice(0, n)
    .map((x) => x.b);
}

// ---------------------------------------------------------------------------
// Page checks for the SEO dashboard
// ---------------------------------------------------------------------------
export type AuditArticle = Linkable & {
  id: string;
  seoTitle: string | null;
  metaDescription: string | null;
  image: string | null;
  imageAlt: string | null;
  html: string;
  publishedAt: string;
  updatedAt: string;
};
export type Issue = { code: string; level: "problem" | "advice"; text: string; found: string };
export type Audit = { article: AuditArticle; issues: Issue[]; links: { path: string; title: string }[]; words: number };

const DAY = 86_400_000;
const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const linksIn = (html: string) => [...html.matchAll(/<a\s[^>]*href="([^"]+)"/gi)].map((m) => m[1].replace(site.url, "")).filter((h) => h.startsWith("/") && !h.startsWith("//"));

/** News gets old faster than a guide. */
export const staleAfterDays = (type?: string) => (type === "guide" || type === "review" ? 180 : 365);

export function auditArticles(list: AuditArticle[], now: number): Audit[] {
  const count = (pick: (a: AuditArticle) => string | null) => {
    const m = new Map<string, number>();
    for (const a of list) {
      const k = pick(a)?.trim().toLowerCase();
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return (v: string | null) => (v ? (m.get(v.trim().toLowerCase()) ?? 0) : 0);
  };
  const sameTitle = count((a) => a.seoTitle || a.title);
  const sameDescription = count((a) => a.metaDescription);

  return list.map((a) => {
    const issues: Issue[] = [];
    const add = (code: string, level: Issue["level"], text: string, found: string | number) => issues.push({ code, level, text, found: String(found) });
    const title = a.seoTitle || a.title;
    const words = plain(a.html).split(" ").filter(Boolean).length;
    const internal = linksIn(a.html);
    const missingAlt = [...a.html.matchAll(/<img\s[^>]*>/gi)].filter((m) => !/\salt="[^"]+"/i.test(m[0])).length;
    const age = Math.floor((now - Date.parse(a.updatedAt || a.publishedAt)) / DAY);

    if (!a.metaDescription) add("description-missing", "problem", "Write a meta description of 90 to 160 characters.", "none");
    else if (a.metaDescription.length > 160 || a.metaDescription.length < 70)
      add("description-length", "advice", "A meta description of 90 to 160 characters is usually shown in full.", `${a.metaDescription.length} characters`);
    if (title.length > 65) add("title-long", "advice", `Search results cut long titles. ${a.seoTitle ? "Shorten the SEO title" : "Add an SEO title"} to at most 60 characters.`, `${title.length} characters`);
    if (sameTitle(title) > 1) add("title-duplicate", "problem", "Another article has the same title in search results. Make it unique.", `${sameTitle(title)} articles`);
    if (sameDescription(a.metaDescription) > 1) add("description-duplicate", "problem", "Another article has the same meta description. Make it unique.", `${sameDescription(a.metaDescription)} articles`);
    if (!a.image) add("image-missing", "problem", "Add a featured image. Without one, the shared link shows only the LevelVexa picture.", "none");
    else if (!a.imageAlt) add("alt-missing", "problem", "Describe the featured image in the alt text.", "none");
    if (missingAlt) add("body-alt-missing", "problem", "Add alt texts to the pictures in the article.", `${missingAlt} pictures`);
    if (words < 250) add("thin", "advice", "This article is very short. Add verified details, or combine it with a related article.", `${words} words`);
    if (!a.tags?.length) add("tags-missing", "advice", "Add 3 to 6 tags. They improve the related articles.", "none");
    if (a.slug.length > 75) add("slug-long", "advice", "Use shorter addresses for new articles. Do not change this one: old links would break.", `${a.slug.length} characters`);
    if (age > staleAfterDays(a.type)) add("outdated", "advice", "Check whether the facts are still right, and update the article only if there is something new.", `${age} days without a change`);

    const links = rankRelated(a, list, 4, 5)
      .filter((b) => !internal.some((h) => h.replace(/[?#].*$/, "") === `/news/${b.slug}`))
      .slice(0, 3)
      .map((b) => ({ path: `/news/${b.slug}`, title: b.title }));
    if (!internal.length && links.length) add("no-links", "advice", "Link to related LevelVexa articles where it helps the reader.", "0 internal links");
    return { article: a, issues, links, words };
  });
}

// ---------------------------------------------------------------------------
// Core Web Vitals: limits published by Google (75th percentile of all visits)
// ---------------------------------------------------------------------------
export const VITALS: Record<string, { name: string; good: number; poor: number; unit: "ms" | "" }> = {
  LCP: { name: "Largest Contentful Paint", good: 2500, poor: 4000, unit: "ms" },
  INP: { name: "Interaction to Next Paint", good: 200, poor: 500, unit: "ms" },
  CLS: { name: "Cumulative Layout Shift", good: 0.1, poor: 0.25, unit: "" },
  FCP: { name: "First Contentful Paint", good: 1800, poor: 3000, unit: "ms" },
  TTFB: { name: "Time to First Byte", good: 800, poor: 1800, unit: "ms" },
};
export const rateVital = (metric: string, v: number) => (v <= VITALS[metric].good ? "Good" : v <= VITALS[metric].poor ? "Needs improvement" : "Poor");
