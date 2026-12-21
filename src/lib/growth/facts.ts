import { z } from "zod";
import type { GrowthArea } from "@/lib/database.types";
import type { GaData, SearchData } from "./google";

/**
 * Turns measured numbers into short facts with a source, and checks that advice is based on them.
 * A number that was not measured is never filled in: it is simply missing.
 */

const n = z.number().catch(0);
const named = z.array(z.object({ name: z.string(), clicks: n })).catch([]);
export const snapshotSchema = z.object({
  articles: n,
  affiliate: z.object({ clicks: n, products: named, stores: named, verified: z.array(z.object({ currency: z.string(), conversions: n, amount: n })).catch([]) }),
  income: z.array(z.object({ kind: z.enum(["sponsorship", "adsense", "other"]), currency: z.string(), amount: n, entries: n })).catch([]),
  subscribers: z.object({ active: n, pending: n, weekly: n, daily: n, deals: n, new: n, unsubscribed: n }),
  newsletter: z.object({ issues: n, sent: n, delivered: n, opened: n, clicked: n, bounced: n }),
  social: z.object({ published: z.record(z.string(), z.number()).catch({}), waiting: n, failed: n }),
});
export type Snapshot = z.output<typeof snapshotSchema>;

export type Fact = { id: string; label: string; value: string; source: "Search Console" | "Google Analytics" | "AdSense" | "LevelVexa database"; path?: string };

const int = (v: number) => Math.round(v).toLocaleString("en-IN");
export const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
/** Change against the period before. Null when there is nothing to compare with. */
export const change = (now: number, before: number | undefined) => (before ? (now - before) / before : null);
const versus = (now: number, before: number | undefined) => {
  const c = change(now, before);
  if (c !== null && Math.abs(c) < 0.005) return " (same as the period before)";
  return c === null ? "" : ` (${c >= 0 ? "+" : ""}${(c * 100).toFixed(0)}% against the period before)`;
};
export const money = (amount: number, currency: string) => new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amount);

/** Adds amounts of the same currency only. */
export function sumMoney(list: { amount: number; currency: string }[]) {
  const by = new Map<string, number>();
  for (const x of list) by.set(x.currency, (by.get(x.currency) ?? 0) + Math.round(x.amount * 100));
  return [...by].map(([currency, cents]) => ({ currency, amount: cents / 100 }));
}

export type Measured = { search: SearchData | null; ga: GaData | null; own: Snapshot; before?: Snapshot };

export function buildFacts({ search, ga, own, before }: Measured): Fact[] {
  const out: Omit<Fact, "id">[] = [];
  if (search) {
    const s = "Search Console" as const;
    const { totals: t, previous: p } = search;
    if (t.impressions) {
      out.push({ label: "Clicks from Google Search", value: int(t.clicks) + versus(t.clicks, p?.clicks), source: s });
      out.push({ label: "Impressions in Google Search", value: int(t.impressions) + versus(t.impressions, p?.impressions), source: s });
      out.push({ label: "Click rate in Google Search", value: pct(t.ctr), source: s });
      out.push({ label: "Average position in Google Search", value: t.position.toFixed(1), source: s });
    }
    for (const q of search.queries.slice(0, 15))
      out.push({ label: `Search query "${q.key}"`, value: `${int(q.clicks)} clicks, ${int(q.impressions)} impressions, position ${q.position.toFixed(1)}`, source: s });
    for (const q of search.pages.slice(0, 10))
      out.push({ label: `Page ${q.key} in Google Search`, value: `${int(q.clicks)} clicks, ${int(q.impressions)} impressions, click rate ${pct(q.ctr)}`, source: s, path: q.key });
  }
  if (ga?.totals.sessions) {
    const s = "Google Analytics" as const;
    const { totals: t, previous: p } = ga;
    out.push({ label: "Active users", value: int(t.users) + versus(t.users, p?.users), source: s });
    out.push({ label: "Sessions", value: int(t.sessions) + versus(t.sessions, p?.sessions), source: s });
    out.push({ label: "Engagement rate", value: pct(t.engagementRate), source: s });
    for (const c of ga.channels.slice(0, 8)) out.push({ label: `Sessions from ${c.name}`, value: int(c.value), source: s });
    for (const c of ga.pages.slice(0, 12)) out.push({ label: `Views of ${c.path}`, value: `${int(c.views)} views, ${Math.round(c.seconds)} seconds average engagement`, source: s, path: c.path });
    for (const c of ga.categories.slice(0, 10)) out.push({ label: `Views of ${c.name} articles`, value: int(c.value), source: s });
    for (const c of ga.social.slice(0, 6)) out.push({ label: `Visits from ${c.name}`, value: int(c.value), source: s });
  }
  const db = "LevelVexa database" as const;
  const add = (label: string, now: number, prev?: number) => {
    if (now || prev) out.push({ label, value: int(now) + versus(now, prev), source: db });
  };
  add("Articles published", own.articles, before?.articles);
  add("Clicks on affiliate products", own.affiliate.clicks, before?.affiliate.clicks);
  for (const p of own.affiliate.products.slice(0, 5)) add(`Clicks on the product ${p.name}`, p.clicks);
  for (const v of own.affiliate.verified) out.push({ label: "Affiliate commission in shop reports", value: `${money(v.amount, v.currency)} from ${int(v.conversions)} orders`, source: db });
  for (const v of own.income) out.push({ label: `Income received (${v.kind})`, value: money(v.amount, v.currency), source: db });
  add("Active newsletter subscribers", own.subscribers.active);
  add("New subscribers", own.subscribers.new, before?.subscribers.new);
  add("Unsubscribed", own.subscribers.unsubscribed, before?.subscribers.unsubscribed);
  add("Newsletter emails sent", own.newsletter.sent);
  if (own.newsletter.delivered) {
    out.push({ label: "Newsletter readers who clicked", value: `${int(own.newsletter.clicked)} of ${int(own.newsletter.delivered)} delivered (${pct(own.newsletter.clicked / own.newsletter.delivered)})`, source: db });
    if (own.newsletter.opened) out.push({ label: "Newsletter emails opened", value: `${int(own.newsletter.opened)} of ${int(own.newsletter.delivered)} delivered (some mail apps open emails by themselves)`, source: db });
  }
  for (const [p, v] of Object.entries(own.social.published)) add(`Posts published on ${p}`, v);
  add("Social posts waiting for approval", own.social.waiting);
  return out.map((f, i) => ({ id: `F${i + 1}`, ...f }));
}

/** Short report in plain words. Only facts, no guesses. */
export function reportSummary(facts: Fact[], problems: string[]) {
  const pick = ["Active users", "Sessions", "Clicks from Google Search", "Articles published", "Clicks on affiliate products", "New subscribers", "Affiliate commission in shop reports", "Income received (sponsorship)", "Income received (adsense)"];
  const lines = pick.flatMap((l) => facts.filter((f) => f.label === l).map((f) => `${f.label}: ${f.value}.`));
  return [...(lines.length ? lines : ["Nothing was measured in this period yet."]), ...problems.map((p) => `Missing: ${p}`)].join("\n");
}

export type Advice = { area: GrowthArea; title: string; detail: string; evidence: string[] };
export type CheckedAdvice = Omit<Advice, "evidence"> & { evidence: { label: string; value: string; source: string }[] };
const NUMBER = /\d+(?:[.,]\d+)*/g;

/** Keeps only advice that names real facts, and whose numbers are in these facts. */
export function checkAdvice(list: Advice[], facts: Fact[]): { kept: CheckedAdvice[]; dropped: number } {
  const plain = (x: string) => x.replace(/,/g, "").replace(/\.0+$/, "");
  const kept = list.flatMap((a) => {
    const used = [...new Set(a.evidence)].flatMap((id) => facts.find((f) => f.id === id) ?? []);
    if (!used.length || used.length < a.evidence.length || !a.title.trim() || !a.detail.trim()) return [];
    const known = new Set((used.map((f) => `${f.label} ${f.value}`).join(" ").match(NUMBER) ?? []).map(plain));
    // Small numbers such as "2 articles a week" are advice, not measured values
    const invented = (`${a.title} ${a.detail}`.match(NUMBER) ?? []).map(plain).filter((x) => Number(x) > 10 && !known.has(x));
    if (invented.length || /\b(buy|purchase) (followers|likes|traffic|backlinks|subscribers)\b/i.test(a.detail)) return [];
    return [{ area: a.area, title: a.title.trim(), detail: a.detail.trim(), evidence: used.map(({ label, value, source }) => ({ label, value, source })) }];
  });
  return { kept, dropped: list.length - kept.length };
}

/** Advice that follows directly from Search Console numbers, without AI. */
export function searchOpportunities(search: SearchData): (CheckedAdvice & { fingerprint: string; path: string | null })[] {
  const e = (label: string, value: string) => ({ label, value, source: "Search Console" });
  const near = search.queries
    .filter((q) => q.impressions >= 50 && q.position > 3 && q.position <= 15)
    .slice(0, 10)
    .map((q) => ({
      area: "seo" as const,
      title: `Close to the top: "${q.key}"`.slice(0, 200),
      detail: "Readers already find LevelVexa with this search. Check that the matching article answers it clearly, near the beginning. Add verified details if something is missing. Do not repeat the words just for the search engine.",
      evidence: [e("Average position", q.position.toFixed(1)), e("Impressions", int(q.impressions)), e("Clicks", int(q.clicks))],
      fingerprint: `gsc:query:${q.key}`.slice(0, 200),
      path: null,
    }));
  const weak = search.pages
    .filter((p) => p.impressions >= 100 && p.position <= 10 && p.ctr < 0.015)
    .slice(0, 10)
    .map((p) => ({
      area: "seo" as const,
      title: `Seen often, clicked rarely: ${p.key}`.slice(0, 200),
      detail: "The page is on the first result page, but few people click. Write a clearer SEO title and meta description that say what the reader gets.",
      evidence: [e("Click rate", pct(p.ctr)), e("Impressions", int(p.impressions)), e("Average position", p.position.toFixed(1))],
      fingerprint: `gsc:page:${p.key}`.slice(0, 200),
      path: p.key,
    }));
  return [...near, ...weak];
}
