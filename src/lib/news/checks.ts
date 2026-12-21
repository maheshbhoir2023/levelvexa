/**
 * News automation safety checks. These are plain code, not AI: the model's answers are
 * only used when they pass the rules below. No imports, so `npm run test:news` can run
 * this file directly.
 */

export type TrustedSource = { name: string; domain: string; kind: "official" | "press" };
export type Fact = { claim: string; quote: string; source_url: string };
export type Page = { url: string; text: string };

// ---------------------------------------------------------------------------
// URLs
// ---------------------------------------------------------------------------

const TRACKING = /^(utm_.*|fbclid|gclid|igshid|mc_cid|mc_eid|ref|ref_src|source|cmpid|ocid)$/i;

/** The same page always gives the same key, whatever the protocol, www, tracking codes or trailing slash. */
export function urlKey(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const query = params.length ? `?${new URLSearchParams(params)}` : "";
  return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${query}`;
}

// Forums and user pages can live on an official domain, but anyone can write there.
const USER_CONTENT_HOST = /^(forums?|devforum|community|answers|discuss|boards?|feedback|wiki)\./i;
const USER_CONTENT_PATH = /^\/([a-z]{2}(-[a-z]{2})?\/)?(forums?|community|boards?|discussions?|users?|wiki|t5)(\/|$)/i;

/** The trusted source a URL belongs to, or null. Sub-domains count; look-alike domains do not. */
export function trustedSourceFor(raw: string, trusted: TrustedSource[]): TrustedSource | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  if (USER_CONTENT_HOST.test(host) || USER_CONTENT_PATH.test(u.pathname)) return null;
  return trusted.find((t) => host === t.domain || host.endsWith(`.${t.domain}`)) ?? null;
}

// ---------------------------------------------------------------------------
// Source verification
// ---------------------------------------------------------------------------

const words = (s: string) =>
  s
    .replace(/\]\([^)]*\)/g, " ") // markdown link targets
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’‘]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Is this quote really on the page? Punctuation, case and line breaks are ignored; wording is not. */
export function quoteIsOnPage(quote: string, pageText: string) {
  const q = words(quote);
  return q.split(" ").length >= 4 && ` ${words(pageText)} `.includes(` ${q} `);
}

export type Verification = {
  ok: boolean;
  reason: string;
  facts: Fact[];
  dropped: number;
  sources: { name: string; url: string; kind: "official" | "press" }[];
};

/**
 * Keeps only facts whose quote was found on a page that was really opened, on a trusted site.
 * The story passes with one official source, or with two different trusted press sites.
 */
export function verifyFacts(facts: Fact[], pages: Page[], trusted: TrustedSource[]): Verification {
  const byKey = new Map<string, Page>();
  for (const p of pages) {
    const k = urlKey(p.url);
    if (k) byKey.set(k, p);
  }

  const kept: Fact[] = [];
  const sources = new Map<string, Verification["sources"][number] & { domain: string }>();
  for (const f of facts) {
    const key = urlKey(f.source_url);
    const page = key ? byKey.get(key) : undefined;
    const source = page && trustedSourceFor(page.url, trusted);
    if (!key || !page || !source || !quoteIsOnPage(f.quote, page.text)) continue;
    kept.push({ ...f, source_url: page.url });
    sources.set(key, { name: source.name, url: page.url, kind: source.kind, domain: source.domain });
  }

  const list = [...sources.values()];
  const official = list.some((s) => s.kind === "official");
  const press = new Set(list.filter((s) => s.kind === "press").map((s) => s.domain)).size;
  const enoughSources = official || press >= 2;
  const ok = enoughSources && kept.length >= 3;
  const reason = ok
    ? official
      ? "Confirmed by an official source"
      : `Confirmed by ${press} independent trusted sites`
    : !enoughSources
      ? "Not confirmed: needs one official source or two different trusted sites"
      : `Not enough confirmed facts (${kept.length} of at least 3)`;

  return {
    ok,
    reason,
    facts: kept,
    dropped: facts.length - kept.length,
    // official sources first; articles allow up to 5 sources
    sources: list
      .sort((a, b) => Number(b.kind === "official") - Number(a.kind === "official"))
      .slice(0, 5)
      .map(({ name, url, kind }) => ({ name, url, kind })),
  };
}

const NUMBER = /\d+(?:[.,:]\d+)*/g;

/** Numbers in the article that appear in none of the confirmed facts: shown to the admin as a warning. */
export function unsupportedNumbers(articleText: string, facts: Fact[]): string[] {
  const norm = (n: string) => n.replace(/,/g, "");
  const known = new Set((facts.map((f) => `${f.claim} ${f.quote}`).join(" ").match(NUMBER) ?? []).map(norm));
  return [...new Set(articleText.match(NUMBER) ?? [])].filter((n) => !known.has(norm(n)));
}

// ---------------------------------------------------------------------------
// Duplicates
// ---------------------------------------------------------------------------

const STOP = new Set(
  "a an and are as at be by for from has have in into is it its new news of on or out s that the their this to update was will with your now gets get official officially reveals revealed announces announced confirms confirmed".split(" "),
);

const titleTokens = (t: string) => new Set(words(t.replace(/(\d)[.,:](\d)/g, "$1_$2").replace(/_/g, "point")).split(" ").filter((w) => w && !STOP.has(w)));

/** 0 = nothing in common, 1 = same words. */
export function titleSimilarity(a: string, b: string) {
  const x = titleTokens(a);
  const y = titleTokens(b);
  if (!x.size || !y.size) return 0;
  const nums = (s: Set<string>) => [...s].filter((w) => /^\d/.test(w));
  const nx = nums(x);
  const ny = nums(y);
  // "Patch 11.1" and "Patch 11.2" are different stories
  if (nx.length && ny.length && !nx.some((n) => y.has(n))) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared);
}

export function findDuplicateTitle(title: string, existing: string[], threshold = 0.6): string | null {
  return existing.find((t) => titleSimilarity(title, t) >= threshold) ?? null;
}

const textTokens = (t: string) => words(t).split(" ").filter((w) => w.length > 2 && !STOP.has(w));

/** Compares whole texts by the words they use: 0 = different, 1 = same. */
export function contentSimilarity(a: string, b: string) {
  const count = (t: string) => {
    const m = new Map<string, number>();
    for (const w of textTokens(t)) m.set(w, (m.get(w) ?? 0) + 1);
    return m;
  };
  const x = count(a);
  const y = count(b);
  let dot = 0;
  for (const [w, c] of x) dot += c * (y.get(w) ?? 0);
  const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((s, c) => s + c * c, 0));
  return dot ? dot / (norm(x) * norm(y)) : 0;
}

export function findDuplicateContent<T extends { title: string; text: string }>(text: string, existing: T[], threshold = 0.82): T | null {
  return existing.find((e) => contentSimilarity(text, e.text) >= threshold) ?? null;
}

/** Runs of 12 or more words that are identical to a source page: too close to copying. Short direct quotes are allowed. */
export function copiedPassages(article: string, pages: Page[], run = 12): string[] {
  const w = words(article.replace(/“[^“”]{1,250}”|"[^"]{1,250}"/g, " ")).split(" ");
  const sources = pages.map((p) => ` ${words(p.text)} `);
  const found: string[] = [];
  for (let i = 0; i + run <= w.length; i++) {
    if (!sources.some((s) => s.includes(` ${w.slice(i, i + run).join(" ")} `))) continue;
    let end = i + run;
    while (end < w.length && sources.some((s) => s.includes(` ${w.slice(i, end + 1).join(" ")} `))) end++;
    found.push(w.slice(i, end).join(" "));
    i = end - 1;
  }
  return found;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Keeps a date only if it is a real calendar date written as YYYY-MM-DD. */
export function cleanDate(text: string | null | undefined): string | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text) ? text : null;
}

/** Is the news current? Up to 4 days old; one day ahead is allowed for time zones. */
export function judgeDate(date: string | null, now = Date.now()): "current" | "old" | "future" | "unknown" {
  if (!date) return "unknown";
  const days = (now - Date.parse(`${date}T00:00:00Z`)) / 86_400_000;
  return days < -1 ? "future" : days > 5 ? "old" : "current";
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** Shortens at a word boundary. */
export function clamp(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[\s,;:.-]+$/, "")}…`;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").trim();

export type Section = { heading: string | null; paragraphs: string[] };

/** The model returns plain text only; the HTML is built here. */
export function sectionsToHtml(sections: Section[]) {
  return sections
    .map((s) => {
      const body = s.paragraphs.filter((p) => p.trim()).map((p) => `<p>${escapeHtml(p)}</p>`);
      return body.length ? [s.heading?.trim() ? `<h2>${escapeHtml(s.heading)}</h2>` : "", ...body].join("") : "";
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Confidence
// ---------------------------------------------------------------------------

export type Conflict = { point: string; details: string; main: boolean };

/** Below this score a story is never written without a person looking at it. */
export const MIN_CONFIDENCE = 60;

/** 0 to 100, counted from what was really found on the pages. The AI model does not choose this number. */
export function confidenceScore(v: Verification, dateOnPage: boolean, conflicts: Conflict[]): number {
  let score = v.sources.some((s) => s.kind === "official") ? 70 : 60;
  if (new Set(v.sources.map((s) => s.name)).size >= 2) score += 10;
  if (v.facts.length >= 5) score += 10;
  if (v.facts.length >= 8) score += 5;
  if (dateOnPage) score += 5;
  score -= conflicts.length * 15 + Math.min(15, v.dropped * 5);
  return Math.max(0, Math.min(100, v.ok ? score : Math.min(score, 39)));
}

// ---------------------------------------------------------------------------
// SEO
// ---------------------------------------------------------------------------

/** Keyword stuffing: a word that is repeated again and again in a short text. */
export function isStuffed(text: string, max = 2) {
  const n = new Map<string, number>();
  for (const w of words(text).split(" ")) if (w.length > 2 && !STOP.has(w)) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n.values()].some((c) => c > max);
}

export type SeoInput = {
  title: string;
  slug: string;
  seo_title: string;
  meta_description: string;
  tags: string[];
  keywords: { phrase: string; reason: string }[];
  internal_links: { path: string; reason: string }[];
};
export type Seo = SeoInput & { notes: string[]; internal_links: { path: string; reason: string; title: string }[] };

/**
 * Accepts the SEO agent's texts only when they are safe: no number that is not a confirmed fact,
 * the same story as before, no stuffing, and links only to pages that exist. Otherwise the
 * writer's version stays.
 */
export function checkSeo(
  seo: SeoInput,
  original: { title: string; seo_title: string; meta_description: string; tags: string[]; text: string },
  facts: Fact[],
  pages: { path: string; title: string }[],
): Seo {
  const notes: string[] = [];
  const story = titleTokens(`${original.title} ${original.seo_title} ${original.tags.join(" ")} ${original.text}`);
  const headline = titleTokens(`${original.title} ${original.seo_title}`);
  /** Most words come from the article, and at least two (or half) from its headline. */
  const sameStory = (t: string) => {
    const own = [...titleTokens(t)];
    const inHeadline = own.filter((w) => headline.has(w)).length;
    return own.length > 0 && own.filter((w) => story.has(w)).length >= own.length / 2 && inHeadline >= Math.min(2, own.length / 2);
  };
  const keep = (name: string, next: string, old: string, min: number, max: number, repeats: number) => {
    const t = next.replace(/\s+/g, " ").trim();
    const problem =
      t.length < min || t.length > max
        ? "its length is wrong"
        : unsupportedNumbers(t, facts).length
          ? "it has a number that is not a confirmed fact"
          : isStuffed(t, repeats)
            ? "it repeats a keyword too often"
            : !sameStory(t) || (name === "headline" && titleSimilarity(t, old) < 0.25)
              ? "it changes the story"
              : null;
    if (!problem) return t;
    if (t) notes.push(`The suggested ${name} was not used: ${problem}.`);
    return old;
  };
  const text = ` ${words(original.text)} `;
  const total = text.trim().split(" ").length;
  const keywords = seo.keywords
    .filter((k) => words(k.phrase))
    .slice(0, 8)
    .map((k) => {
      const phrase = words(k.phrase);
      const uses = text.split(` ${phrase} `).length - 1;
      if (uses > 5 && (uses * phrase.split(" ").length) / total > 0.03) notes.push(`"${k.phrase}" is used ${uses} times in the article. Use it less often.`);
      return { phrase: clamp(k.phrase, 80), reason: clamp(k.reason, 200) };
    });
  const links = new Map<string, Seo["internal_links"][number]>();
  for (const l of seo.internal_links) {
    const page = pages.find((p) => p.path === l.path);
    if (page && links.size < 5) links.set(l.path, { path: page.path, title: page.title, reason: clamp(l.reason, 200) });
  }
  return {
    title: keep("headline", seo.title, original.title, 20, 110, 2),
    slug: sameStory(seo.slug) && !unsupportedNumbers(seo.slug, facts).length ? seo.slug : "", // empty: made from the headline
    seo_title: keep("SEO title", seo.seo_title, original.seo_title, 15, 65, 2),
    meta_description: keep("meta description", seo.meta_description, original.meta_description, 60, 165, 3),
    tags: seo.tags.length ? seo.tags : original.tags,
    keywords,
    internal_links: [...links.values()],
    notes,
  };
}
