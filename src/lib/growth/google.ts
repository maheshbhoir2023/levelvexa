import "server-only";
import { createSign } from "node:crypto";
import { games } from "@/data/games";
import { site } from "@/data/site";
import { addDays, dayIST } from "@/lib/schedule";

/**
 * Google Search Console, Google Analytics 4 and AdSense, read only, with plain HTTPS calls.
 * Search Console and Analytics use a service account. AdSense does not support service accounts,
 * so it needs a refresh token of the AdSense owner.
 */

export type Row = { key: string; clicks: number; impressions: number; ctr: number; position: number };
type SearchTotals = Omit<Row, "key">;
export type SearchData = { from: string; to: string; totals: SearchTotals; previous: SearchTotals | null; days: { day: string; clicks: number; impressions: number }[]; pages: Row[]; queries: Row[] };
type GaTotals = { users: number; newUsers: number; sessions: number; views: number; engagementRate: number; seconds: number };
export type GaData = {
  from: string;
  to: string;
  totals: GaTotals;
  previous: GaTotals | null;
  days: { day: string; users: number }[];
  channels: { name: string; value: number }[];
  pages: { path: string; views: number; seconds: number }[];
  categories: { name: string; value: number }[];
  social: { name: string; value: number }[];
};
export type AdsData = { from: string; to: string; currency: string; earnings: number; pageViews: number; impressions: number; clicks: number; days: { day: string; value: number }[]; units: { name: string; earnings: number; impressions: number; clicks: number }[] };
export type Loaded<T> = { data: T; error: null } | { data: null; error: string; missing?: string[] };

const env = (name: string) => process.env[name]?.trim() || "";
const absent = (...names: string[]) => names.filter((n) => !env(n));
export const missingFor = {
  search: () => absent("GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY", "GSC_SITE_URL"),
  analytics: () => absent("GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY", "GA4_PROPERTY_ID"),
  adsense: () => absent("ADSENSE_ACCOUNT_ID", "ADSENSE_OAUTH_CLIENT_ID", "ADSENSE_OAUTH_CLIENT_SECRET", "ADSENSE_OAUTH_REFRESH_TOKEN"),
};

// ---------------------------------------------------------------------------
// Access
// ---------------------------------------------------------------------------
const tokens = new Map<string, { value: string; until: number }>();

async function askToken(id: string, body: Record<string, string>) {
  const known = tokens.get(id);
  if (known && known.until > Date.now()) return known.value;
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams(body), signal: AbortSignal.timeout(15_000), cache: "no-store" });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.access_token) throw new Error(`Google did not accept the access data (${json?.error ?? res.status}).`);
  tokens.set(id, { value: json.access_token, until: Date.now() + (Number(json.expires_in) || 3600) * 1000 - 120_000 });
  return json.access_token as string;
}

const b64 = (v: string | object) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

function serviceToken(scope: string) {
  const email = env("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  const now = Math.floor(Date.now() / 1000);
  const claims = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(claims).sign(env("GOOGLE_SERVICE_ACCOUNT_KEY").replace(/\\n/g, "\n"), "base64url");
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY is not a valid private key.");
  }
  return askToken(`${email}|${scope}`, { grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${claims}.${signature}` });
}

async function call<T>(name: string, url: string, token: string, body?: object): Promise<T> {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const hint = res.status === 403 ? " Check that the account has access and that the API is switched on." : res.status === 429 ? " The daily limit is reached." : "";
    throw new Error(`${name}: ${String(json?.error?.message ?? `error ${res.status}`).slice(0, 200)}${hint}`);
  }
  return json as T;
}

/** Good answers are kept for 15 minutes, so opening the dashboard often does not use up the limits. */
const kept = new Map<string, { data: unknown; until: number }>();
async function load<T>(key: string, missing: string[], work: () => Promise<T>, fresh = false): Promise<Loaded<T>> {
  if (missing.length) return { data: null, error: `Not connected. Missing settings: ${missing.join(", ")}`, missing };
  const known = kept.get(key);
  if (!fresh && known && known.until > Date.now()) return { data: known.data as T, error: null };
  try {
    const data = await work();
    if (kept.size > 50) kept.clear();
    kept.set(key, { data, until: Date.now() + 15 * 60_000 });
    return { data, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? (e.name === "TimeoutError" ? "Google did not answer in time." : e.message) : "Unknown error" };
  }
}

const num = (v: unknown) => Number(v) || 0;

// ---------------------------------------------------------------------------
// Search Console. Final numbers are about 3 days old.
// ---------------------------------------------------------------------------
const GSC = "https://www.googleapis.com/auth/webmasters.readonly";
type GscRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

export function getSearch(days: number, fresh = false, now = Date.now()): Promise<Loaded<SearchData>> {
  const to = addDays(dayIST(now), -3);
  return load(`gsc|${days}|${to}`, missingFor.search(), async () => {
    const property = env("GSC_SITE_URL");
    const token = await serviceToken(GSC);
    const query = async (from: string, until: string, dimension?: "date" | "page" | "query", rowLimit = 1) =>
      (
        await call<{ rows?: GscRow[] }>("Search Console", `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, token, {
          startDate: from, endDate: until, rowLimit, ...(dimension ? { dimensions: [dimension] } : {}),
        })
      ).rows ?? [];
    const from = addDays(to, 1 - days);
    const [total, before, byDay, pages, queries] = await Promise.all([
      query(from, to), query(addDays(from, -days), addDays(from, -1)), query(from, to, "date", days), query(from, to, "page", 50), query(from, to, "query", 100),
    ]);
    const totals = (r?: GscRow): SearchTotals => ({ clicks: num(r?.clicks), impressions: num(r?.impressions), ctr: num(r?.ctr), position: num(r?.position) });
    const row = (r: GscRow): Row => ({ key: (r.keys?.[0] ?? "").replace(/^https?:\/\/(www\.)?[^/]+/, "") || "/", ...totals(r) });
    const measured = new Map(byDay.map((r) => [r.keys?.[0], r]));
    return {
      from, to,
      totals: totals(total[0]),
      previous: before[0] ? totals(before[0]) : null,
      // Google leaves out days without impressions. These days are really zero.
      days: Array.from({ length: days }, (_, i) => addDays(from, i)).map((day) => ({ day, clicks: num(measured.get(day)?.clicks), impressions: num(measured.get(day)?.impressions) })),
      pages: pages.map(row),
      queries: queries.map((r) => ({ ...row(r), key: r.keys?.[0] ?? "" })),
    };
  }, fresh);
}

/** Is one page in the Google index? Google allows 2,000 questions a day for one website. */
export async function inspectUrl(path: string) {
  const token = await serviceToken(GSC);
  const r = await call<{ inspectionResult?: { indexStatusResult?: { verdict?: string; coverageState?: string; lastCrawlTime?: string } } }>(
    "URL Inspection", "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", token, { inspectionUrl: `${site.url}${path}`, siteUrl: env("GSC_SITE_URL") },
  );
  const s = r.inspectionResult?.indexStatusResult;
  return { verdict: s?.verdict ?? "VERDICT_UNSPECIFIED", coverage: s?.coverageState ?? null, crawled: s?.lastCrawlTime ?? null };
}

// ---------------------------------------------------------------------------
// Google Analytics 4
// ---------------------------------------------------------------------------
type GaReport = { rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[] };
const SOCIAL = /instagram|facebook|^fb$|youtube|^x$|twitter|^t\.co$|pinterest/i;

export function getAnalytics(days: number, categoryOf: Map<string, string>, fresh = false, now = Date.now()): Promise<Loaded<GaData>> {
  const to = addDays(dayIST(now), -1);
  return load(`ga|${days}|${to}`, missingFor.analytics(), async () => {
    const token = await serviceToken("https://www.googleapis.com/auth/analytics.readonly");
    const from = addDays(to, 1 - days);
    const report = async (metrics: string[], dimension?: string, limit = 25, range = [from, to]) =>
      (
        await call<GaReport>("Google Analytics", `https://analyticsdata.googleapis.com/v1beta/properties/${env("GA4_PROPERTY_ID").replace(/\D/g, "")}:runReport`, token, {
          dateRanges: [{ startDate: range[0], endDate: range[1] }],
          metrics: metrics.map((name) => ({ name })),
          ...(dimension ? { dimensions: [{ name: dimension }], limit: String(limit), orderBys: [{ metric: { metricName: metrics[0] }, desc: true }] } : {}),
        })
      ).rows?.map((r) => ({ key: r.dimensionValues?.[0]?.value ?? "", v: (r.metricValues ?? []).map((m) => num(m.value)) })) ?? [];
    const total = ["activeUsers", "newUsers", "sessions", "screenPageViews", "engagementRate", "userEngagementDuration"];
    const [sum, before, byDay, channels, pages, sources] = await Promise.all([
      report(total), report(total, undefined, 1, [addDays(from, -days), addDays(from, -1)]), report(["activeUsers"], "date", days),
      report(["sessions"], "sessionDefaultChannelGroup"), report(["screenPageViews", "userEngagementDuration", "activeUsers"], "pagePath", 250), report(["sessions"], "sessionSource", 100),
    ]);
    const totals = (v?: number[]): GaTotals => ({ users: v?.[0] ?? 0, newUsers: v?.[1] ?? 0, sessions: v?.[2] ?? 0, views: v?.[3] ?? 0, engagementRate: v?.[4] ?? 0, seconds: v?.[0] ? (v[5] ?? 0) / v[0] : 0 });
    const users = new Map(byDay.map((r) => [r.key.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"), r.v[0]]));
    const groups = new Map<string, number>();
    for (const p of pages) {
      const slug = p.key.match(/^\/(?:news|games)\/([^/?#]+)/)?.[1];
      const name = slug && (categoryOf.get(slug) ?? games.find((g) => g.slug === slug)?.name);
      if (name) groups.set(name, (groups.get(name) ?? 0) + p.v[0]);
    }
    const list = (m: { key: string; v: number[] }[]) => m.map((r) => ({ name: r.key || "(not set)", value: r.v[0] }));
    return {
      from, to,
      totals: totals(sum[0]?.v),
      previous: before[0] ? totals(before[0].v) : null,
      days: Array.from({ length: days }, (_, i) => addDays(from, i)).map((day) => ({ day, users: users.get(day) ?? 0 })),
      channels: list(channels),
      pages: pages.slice(0, 50).map((r) => ({ path: r.key, views: r.v[0], seconds: r.v[2] ? r.v[1] / r.v[2] : 0 })),
      categories: [...groups].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
      social: list(sources.filter((r) => SOCIAL.test(r.key))),
    };
  }, fresh);
}

// ---------------------------------------------------------------------------
// AdSense: Google calls these earnings "estimated" until they are paid
// ---------------------------------------------------------------------------
type AdsReport = { headers?: { name: string; currencyCode?: string }[]; rows?: { cells: { value: string }[] }[]; totals?: { cells: { value: string }[] } };

export function getAdsense(days: number, fresh = false, now = Date.now()): Promise<Loaded<AdsData>> {
  const to = addDays(dayIST(now), -1);
  return load(`ads|${days}|${to}`, missingFor.adsense(), async () => {
    const token = await askToken("adsense", {
      grant_type: "refresh_token", client_id: env("ADSENSE_OAUTH_CLIENT_ID"), client_secret: env("ADSENSE_OAUTH_CLIENT_SECRET"), refresh_token: env("ADSENSE_OAUTH_REFRESH_TOKEN"),
    });
    const from = addDays(to, 1 - days);
    const metrics = ["ESTIMATED_EARNINGS", "PAGE_VIEWS", "IMPRESSIONS", "CLICKS"];
    const report = (dimension: "DATE" | "AD_UNIT_NAME", used: string[]) => {
      const q = new URLSearchParams({ dimensions: dimension, dateRange: "CUSTOM" });
      for (const m of used) q.append("metrics", m);
      for (const [name, day] of [["startDate", from], ["endDate", to]] as const) {
        const [y, m, d] = day.split("-").map(Number);
        q.set(`${name}.year`, String(y));
        q.set(`${name}.month`, String(m));
        q.set(`${name}.day`, String(d));
      }
      return call<AdsReport>("AdSense", `https://adsense.googleapis.com/v2/accounts/${env("ADSENSE_ACCOUNT_ID").replace(/^accounts\//, "")}/reports:generate?${q}`, token);
    };
    const [byDay, byUnit] = await Promise.all([report("DATE", metrics), report("AD_UNIT_NAME", ["ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS"])]);
    const cell = (r: { cells: { value: string }[] } | undefined, i: number) => num(r?.cells[i]?.value);
    const measured = new Map((byDay.rows ?? []).map((r) => [r.cells[0]?.value, cell(r, 1)]));
    return {
      from, to,
      currency: byDay.headers?.find((h) => h.name === "ESTIMATED_EARNINGS")?.currencyCode ?? "USD",
      earnings: cell(byDay.totals, 1), pageViews: cell(byDay.totals, 2), impressions: cell(byDay.totals, 3), clicks: cell(byDay.totals, 4),
      days: Array.from({ length: days }, (_, i) => addDays(from, i)).map((day) => ({ day, value: measured.get(day) ?? 0 })),
      units: (byUnit.rows ?? []).map((r) => ({ name: r.cells[0]?.value ?? "", earnings: cell(r, 1), impressions: cell(r, 2), clicks: cell(r, 3) })),
    };
  }, fresh);
}
