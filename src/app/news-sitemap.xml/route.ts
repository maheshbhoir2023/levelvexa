import { connection } from "next/server";
import { site } from "@/data/site";
import { getPublishedArticles } from "@/lib/content";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Google News sitemap: only articles of the last two days, as Google asks for. */
export async function GET() {
  await connection();
  const since = Date.now() - 2 * 86_400_000;
  const fresh = (await getPublishedArticles()).filter((a) => !a.isDemo && Date.parse(a.date) >= since);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${fresh
  .map(
    (a) => `<url><loc>${site.url}/news/${a.slug}</loc><news:news><news:publication><news:name>${site.name}</news:name><news:language>en</news:language></news:publication><news:publication_date>${new Date(a.date).toISOString()}</news:publication_date><news:title>${esc(a.title)}</news:title></news:news></url>`,
  )
  .join("\n")}
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=300" } });
}
