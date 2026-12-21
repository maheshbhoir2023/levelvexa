import type { MetadataRoute } from "next";
import { games } from "@/data/games";
import { infoPages } from "@/data/pages";
import { site } from "@/data/site";
import { getPublishedArticles } from "@/lib/content";
import { shareImage } from "@/lib/seo";
import { getStore } from "@/lib/store/data";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/news", "/games", "/reviews", "/esports", "/community", "/store"];
  const articles = (await getPublishedArticles()).filter((a) => !a.isDemo);
  const store = await getStore();
  return [
    ...pages.map((p) => ({ url: `${site.url}${p}`, changeFrequency: "daily" as const, priority: p ? 0.8 : 1 })),
    ...articles.map((a) => ({ url: `${site.url}/news/${a.slug}`, lastModified: a.updatedAt ?? a.date, priority: 0.7, ...(a.image ? { images: [`${site.url}${shareImage(a.slug)}`] } : {}) })),
    ...store.categories.map((c) => ({ url: `${site.url}/store/${c.slug}`, changeFrequency: "daily" as const, priority: 0.6 })),
    ...(store.isDemo ? [] : store.products.map((p) => ({ url: `${site.url}/store/product/${p.slug}`, priority: 0.5 }))),
    ...games.map((g) => ({ url: `${site.url}/games/${g.slug}`, priority: 0.6 })),
    ...Object.keys(infoPages).map((k) => ({ url: `${site.url}/${k}`, priority: 0.3 })),
  ];
}
