import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import type { Platform } from "@/lib/database.types";
import { finalText } from "./social";

/**
 * Publishing through the official platform interfaces. Only approved posts get here (the database
 * hands them out), and a post counts as published only when the platform returned its number.
 * YouTube needs a finished video file, so it is always published by hand.
 */

export type ApiPost = { id: string; platform: Platform; title: string; body: string; hashtags: string[]; link_url: string; image: string | null; imageAlt: string };
/** retry: certainly not posted. failed: not posted, or unknown; never sent again without an admin. */
export type PublishResult = { outcome: "published"; id: string; url: string } | { outcome: "retry" | "failed"; error: string };

const env = (name: string) => process.env[name]?.trim() || "";
const NEEDED: Record<Platform, string[]> = {
  facebook: ["FACEBOOK_PAGE_ID", "META_PAGE_ACCESS_TOKEN"],
  instagram: ["INSTAGRAM_ACCOUNT_ID", "META_PAGE_ACCESS_TOKEN"],
  x: ["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_TOKEN_SECRET"],
  pinterest: ["PINTEREST_APP_ID", "PINTEREST_APP_SECRET", "PINTEREST_REFRESH_TOKEN", "PINTEREST_BOARD_ID"],
  youtube: [],
};
/** Names of missing settings, never their values. */
export const missingSocialConfig = (p: Platform) => NEEDED[p].filter((n) => !env(n));

class ApiError extends Error {
  readonly retry: boolean;
  constructor(message: string, retry: boolean) {
    super(message);
    this.retry = retry;
  }
}

type Reply = Record<string, unknown> & { id?: string };
async function ask(name: string, url: string, init: RequestInit): Promise<Reply> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000), cache: "no-store" });
  const json = (await res.json().catch(() => null)) as (Reply & { error?: { message?: string } | string; detail?: string; message?: string }) | null;
  if (!res.ok) {
    const e = json?.error;
    const message = (typeof e === "object" ? e?.message : e) ?? json?.detail ?? json?.message ?? "";
    // Too many requests: the platform refused it, so it is safe to try later
    throw new ApiError(`${name} answered with error ${res.status}. ${String(message).slice(0, 300)}`.trim(), res.status === 429);
  }
  return json ?? {};
}
const needId = (name: string, r: Reply) => {
  if (typeof r.id === "string" && r.id) return r.id;
  throw new ApiError(`${name} did not confirm the post. Look at the platform before you try again.`, false);
};

// ---- Meta (Facebook Page and Instagram professional account) -------------------------
const GRAPH = "https://graph.facebook.com/v27.0";
const meta = (path: string, body?: object) =>
  ask("Meta", `${GRAPH}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${env("META_PAGE_ACCESS_TOKEN")}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body && JSON.stringify(body),
  });

async function facebook(p: ApiPost) {
  const id = needId("Facebook", await meta(`${env("FACEBOOK_PAGE_ID")}/feed`, { message: finalText(p), link: p.link_url }));
  return { id, url: `https://www.facebook.com/${id}` };
}

async function instagram(p: ApiPost) {
  if (!p.image) throw new ApiError("Instagram needs a picture. Add a featured image to the article.", false);
  const account = env("INSTAGRAM_ACCOUNT_ID");
  const container = needId("Instagram", await meta(`${account}/media`, { image_url: p.image, caption: finalText(p), alt_text: p.imageAlt }));
  for (let i = 0; ; i++) {
    const { status_code } = await meta(`${container}?fields=status_code`);
    if (status_code === "FINISHED") break;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new ApiError("Instagram could not read the picture.", false);
    if (i >= 8) throw new ApiError("Instagram is still preparing the picture.", true); // nothing is online yet
    await new Promise((r) => setTimeout(r, 5000));
  }
  const id = needId("Instagram", await meta(`${account}/media_publish`, { creation_id: container }));
  const link = await meta(`${id}?fields=permalink`).catch(() => null);
  return { id, url: typeof link?.permalink === "string" ? link.permalink : "https://www.instagram.com/" };
}

// ---- X -------------------------------------------------------------------------------
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** OAuth 1.0a signature. A JSON body is not part of it. */
export function oauthHeader(method: string, rawUrl: string, keys: { key: string; secret: string; token: string; tokenSecret: string }, nonce = randomBytes(16).toString("hex"), time = Math.floor(Date.now() / 1000)) {
  const url = new URL(rawUrl);
  const oauth: Record<string, string> = {
    oauth_consumer_key: keys.key, oauth_nonce: nonce, oauth_signature_method: "HMAC-SHA1", oauth_timestamp: String(time), oauth_token: keys.token, oauth_version: "1.0",
  };
  const params = [...url.searchParams, ...Object.entries(oauth)].map(([k, v]) => [enc(k), enc(v)]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
  const base = [method, enc(`${url.origin}${url.pathname}`), enc(params.map((p) => p.join("=")).join("&"))].join("&");
  oauth.oauth_signature = createHmac("sha1", `${enc(keys.secret)}&${enc(keys.tokenSecret)}`).update(base).digest("base64");
  return `OAuth ${Object.keys(oauth).sort().map((k) => `${enc(k)}="${enc(oauth[k])}"`).join(", ")}`;
}

const xCall = (method: "GET" | "POST", url: string, body?: object, extra: Record<string, string> = {}) =>
  ask("X", url, {
    method,
    headers: {
      Authorization: oauthHeader(method, url, { key: env("X_API_KEY"), secret: env("X_API_SECRET"), token: env("X_ACCESS_TOKEN"), tokenSecret: env("X_ACCESS_TOKEN_SECRET") }),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...extra,
    },
    body: body && JSON.stringify(body),
  });

async function x(p: ApiPost) {
  const r = await xCall("POST", "https://api.x.com/2/tweets", { text: finalText(p) }, { "Idempotency-Key": p.id });
  const id = needId("X", (r.data ?? {}) as Reply);
  return { id, url: `https://x.com/i/status/${id}` };
}

// ---- Pinterest -----------------------------------------------------------------------
async function pinterest(p: ApiPost) {
  if (!p.image) throw new ApiError("Pinterest needs a picture. Add a featured image to the article.", false);
  const basic = Buffer.from(`${env("PINTEREST_APP_ID")}:${env("PINTEREST_APP_SECRET")}`).toString("base64");
  const access = await ask("Pinterest sign-in", "https://api.pinterest.com/v5/oauth/token", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: env("PINTEREST_REFRESH_TOKEN") }),
  });
  const r = await ask("Pinterest", "https://api.pinterest.com/v5/pins", {
    method: "POST",
    headers: { Authorization: `Bearer ${access.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ board_id: env("PINTEREST_BOARD_ID"), title: p.title, description: finalText(p), alt_text: p.imageAlt.slice(0, 500), link: p.link_url, media_source: { source_type: "image_url", url: p.image } }),
  });
  const id = needId("Pinterest", r);
  return { id, url: `https://www.pinterest.com/pin/${id}/` };
}

const SENDERS: Partial<Record<Platform, (p: ApiPost) => Promise<{ id: string; url: string }>>> = { facebook, instagram, x, pinterest };

export async function publishPost(p: ApiPost): Promise<PublishResult> {
  const missing = missingSocialConfig(p.platform);
  const send = SENDERS[p.platform];
  if (!send) return { outcome: "failed", error: "This platform is published by hand." };
  if (missing.length) return { outcome: "failed", error: `Missing settings: ${missing.join(", ")}. Publish by hand, or add them and approve again.` };
  try {
    return { outcome: "published", ...(await send(p)) };
  } catch (e) {
    if (e instanceof ApiError) return { outcome: e.retry ? "retry" : "failed", error: e.message };
    // No answer: the post may be online
    return { outcome: "failed", error: `No clear answer from the platform (${e instanceof Error ? e.name : "error"}). Look at the platform first: the post may be online already.` };
  }
}

export type Metrics = { likes?: number; comments?: number; shares?: number; views?: number };
const count = (v: unknown) => (typeof v === "number" ? v : undefined);

/** Reactions of a post that was published through the interface. Null when the platform gives none. */
export async function readMetrics(platform: Platform, id: string): Promise<Metrics | null> {
  if (missingSocialConfig(platform).length) return null;
  if (platform === "facebook") {
    const r = (await meta(`${id}?fields=likes.summary(true).limit(0),comments.summary(true).limit(0),shares`)) as { likes?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } }; shares?: { count?: number } };
    return { likes: count(r.likes?.summary?.total_count), comments: count(r.comments?.summary?.total_count), shares: count(r.shares?.count) };
  }
  if (platform === "instagram") {
    const r = await meta(`${id}?fields=like_count,comments_count`);
    return { likes: count(r.like_count), comments: count(r.comments_count) };
  }
  if (platform === "x") {
    const r = (await xCall("GET", `https://api.x.com/2/tweets/${id}?tweet.fields=public_metrics`)) as { data?: { public_metrics?: Record<string, number> } };
    const m = r.data?.public_metrics;
    return m ? { likes: count(m.like_count), comments: count(m.reply_count), shares: count(m.retweet_count), views: count(m.impression_count) } : null;
  }
  return null;
}
