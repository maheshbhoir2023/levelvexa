import "server-only";
import { trustedSourceFor, type TrustedSource } from "@/lib/news/checks";
import { parseFeed, toIsoDate, type Lead } from "@/lib/news/feeds";

/**
 * Headlines from permitted RSS feeds and, if configured, NewsAPI.org.
 * Only title, link and date are used, as hints for the research agent. A feed that fails is skipped.
 */

const WINDOW_MS = 48 * 60 * 60_000;
const MAX_FEED_BYTES = 3_000_000;

async function readFeed(source: TrustedSource & { feed_url: string }): Promise<Lead[]> {
  const res = await fetch(source.feed_url, { signal: AbortSignal.timeout(15_000), cache: "no-store", headers: { Accept: "application/rss+xml, application/atom+xml, application/xml" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  if (xml.length > MAX_FEED_BYTES) throw new Error("the feed is too large");
  return parseFeed(xml, `${source.name} RSS`);
}

async function readNewsApi(games: string[], trusted: TrustedSource[]): Promise<Lead[]> {
  const params = new URLSearchParams({
    q: games.map((g) => `"${g.replace(/"/g, "")}"`).join(" OR ").slice(0, 500),
    searchIn: "title",
    domains: trusted.map((t) => t.domain).join(","),
    from: new Date(Date.now() - WINDOW_MS).toISOString().slice(0, 19),
    language: "en",
    sortBy: "publishedAt",
    pageSize: "50",
  });
  const res = await fetch(`https://newsapi.org/v2/everything?${params}`, {
    headers: { "X-Api-Key": process.env.NEWS_API_KEY! },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { articles?: { title?: string; url?: string; publishedAt?: string }[] };
  return (body.articles ?? []).flatMap((a) => (a.title && a.url ? [{ title: a.title, url: a.url, publishedAt: toIsoDate(a.publishedAt), via: "NewsAPI" }] : []));
}

export async function collectLeads(games: string[], trusted: (TrustedSource & { feed_url: string | null })[]) {
  const jobs: { name: string; run: () => Promise<Lead[]> }[] = trusted.flatMap((t) =>
    t.feed_url ? [{ name: `${t.name} RSS`, run: () => readFeed({ ...t, feed_url: t.feed_url! }) }] : [],
  );
  if (process.env.NEWS_API_KEY) jobs.push({ name: "NewsAPI", run: () => readNewsApi(games, trusted) });

  const results = await Promise.allSettled(jobs.map((j) => j.run()));
  const problems: string[] = [];
  const leads: Lead[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") leads.push(...r.value);
    else problems.push(`${jobs[i].name}: ${r.reason instanceof Error ? r.reason.message : "failed"}`);
  });
  const fresh = leads.filter((l) => l.publishedAt && Date.now() - Date.parse(l.publishedAt) <= WINDOW_MS && trustedSourceFor(l.url, trusted));
  return { leads: fresh.slice(0, 60), problems };
}
