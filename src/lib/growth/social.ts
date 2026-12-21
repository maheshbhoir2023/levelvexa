import { isStuffed, unsupportedNumbers } from "@/lib/news/checks";
import type { Platform } from "@/lib/database.types";

/** Rules for social posts: lengths, hashtags, links and manual publishing. No secrets, no network. */

export const PLATFORMS: Record<
  Platform,
  { name: string; body: string; max: number; tags: number; titleMax: number; image: "wide" | "square" | "tall"; hosts: string[]; publishAt: string; how: string }
> = {
  instagram: {
    name: "Instagram", body: "Caption", max: 2200, tags: 8, titleMax: 0, image: "square", hosts: ["instagram.com"], publishAt: "https://www.instagram.com/",
    how: "Download the picture, create a post in the Instagram app or website, and paste the text. Links in captions cannot be tapped, so add the article link to your profile or a story.",
  },
  facebook: {
    name: "Facebook", body: "Post text", max: 2000, tags: 3, titleMax: 0, image: "wide", hosts: ["facebook.com", "fb.com"], publishAt: "https://www.facebook.com/sharer/sharer.php?u={url}",
    how: "Open the share window, choose your Page and paste the text. Facebook builds the link preview from the article.",
  },
  youtube: {
    name: "YouTube Shorts", body: "Description", max: 4500, tags: 5, titleMax: 100, image: "wide", hosts: ["youtube.com", "youtu.be"], publishAt: "https://studio.youtube.com/",
    how: "Record the script as a vertical video of up to 60 seconds. Upload it in YouTube Studio with this title and description.",
  },
  x: {
    name: "X", body: "Post", max: 280, tags: 2, titleMax: 0, image: "wide", hosts: ["x.com", "twitter.com"], publishAt: "https://x.com/intent/post?text={text}",
    how: "Open X with the finished text and press Post.",
  },
  pinterest: {
    name: "Pinterest", body: "Pin description", max: 500, tags: 4, titleMax: 100, image: "tall", hosts: ["pinterest.com", "pin.it"], publishAt: "https://www.pinterest.com/pin/create/button/?url={url}&media={image}&description={body}",
    how: "Open the pin window, choose a board and save the pin.",
  },
};
export const platformList = Object.keys(PLATFORMS) as Platform[];

export type PostText = { platform: Platform; title: string; body: string; script: string | null; hashtags: string[]; image_concept: string | null; link_url: string };

/** Article address with campaign marks, so analytics can show which network brought the visit. */
export function trackedLink(url: string, source: string, medium: string, campaign: string) {
  const u = new URL(url);
  u.searchParams.set("utm_source", source);
  u.searchParams.set("utm_medium", medium);
  u.searchParams.set("utm_campaign", campaign);
  return u.toString();
}

/** Length as X counts it: a link has 23 characters, emoji and many non-Latin letters count twice. */
export function xLength(text: string) {
  let n = 0;
  const rest = text.replace(/https?:\/\/\S+/g, () => ((n += 23), ""));
  for (const c of rest) {
    const p = c.codePointAt(0)!;
    n += p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2;
  }
  return n;
}

export const cleanTag = (t: string) => t.normalize("NFKD").replace(/[^A-Za-z0-9_]/g, "").slice(0, 40);

/** The text exactly as it is published. */
export function finalText(p: Pick<PostText, "platform" | "body" | "hashtags" | "link_url">) {
  const tags = p.hashtags.map((t) => `#${t}`).join(" ");
  // Facebook and Pinterest have their own field for the link; Instagram shows links only as plain text
  const link = p.platform === "x" || p.platform === "youtube" ? p.link_url : "";
  return [p.body.trim(), p.platform === "youtube" && link ? `Read the full story: ${link}` : link, tags].filter(Boolean).join(p.platform === "x" ? "\n" : "\n\n");
}

export const textLength = (p: Pick<PostText, "platform" | "body" | "hashtags" | "link_url">) => (p.platform === "x" ? xLength(finalText(p)) : finalText(p).length);

const BAIT = /\b(follow (?:for|4) follow|f4f|l4l|like (?:for|4) like|sub (?:for|4) sub|buy followers|free followers|tag \d+ friends|share to win)\b/i;

/** Why a post cannot be approved, or an empty list. */
export function postProblems(p: PostText): string[] {
  const rule = PLATFORMS[p.platform];
  const out: string[] = [];
  const length = textLength(p);
  if (!p.body.trim()) out.push(`${rule.body} is empty.`);
  if (length > rule.max) out.push(`The text is too long for ${rule.name}: ${length} of ${rule.max} characters.`);
  if (rule.titleMax && !p.title.trim()) out.push("The title is missing.");
  if (rule.titleMax && p.title.length > rule.titleMax) out.push(`The title is too long: ${p.title.length} of ${rule.titleMax} characters.`);
  if (p.hashtags.length > rule.tags) out.push(`Use at most ${rule.tags} hashtags on ${rule.name}.`);
  if (p.platform === "youtube" && !p.script?.trim()) out.push("The script for the Short is missing.");
  if (BAIT.test(`${p.title} ${p.body} ${p.hashtags.join(" ")}`)) out.push("Remove the engagement bait. Platforms punish it, and LevelVexa does not use it.");
  return out;
}

const cut = (s: string, max: number) => {
  const t = s.replace(/[ \t]+/g, " ").trim();
  if (t.length <= max) return t;
  const part = t.slice(0, max - 1);
  return `${part.slice(0, Math.max(part.lastIndexOf(" "), max * 0.6)).replace(/[\s,;:.–-]+$/, "")}…`;
};

/** Shortens a post until it fits: first fewer hashtags on X, then a shorter text. */
export function fitPost(p: PostText): PostText {
  const rule = PLATFORMS[p.platform];
  const tags = [...new Map(p.hashtags.map(cleanTag).filter((t) => t.length > 1).map((t) => [t.toLowerCase(), t])).values()].slice(0, rule.tags);
  const out: PostText = { ...p, title: rule.titleMax ? cut(p.title, rule.titleMax) : "", body: p.body.trim(), hashtags: tags, script: p.platform === "youtube" ? p.script : null };
  while (textLength(out) > rule.max) {
    if (p.platform === "x" && out.hashtags.length > 1) out.hashtags = out.hashtags.slice(0, -1);
    else {
      const next = cut(out.body, Math.min(out.body.length - 1, out.body.length - (textLength(out) - rule.max)));
      if (next.length >= out.body.length || out.body.length < 20) break;
      out.body = next;
    }
  }
  return out;
}

export type SocialArticle = { title: string; excerpt: string; text: string; category: string; tags: string[]; url: string; slug: string };

/** Plain posts made from the approved article only. Used without an AI key, and when an AI text is not acceptable. */
export function templatePosts(a: SocialArticle): PostText[] {
  const tags = [a.category, ...a.tags, "gaming"].map(cleanTag).filter(Boolean);
  const link = (p: Platform) => trackedLink(a.url, p, "social", a.slug);
  const sentences = a.text.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()).filter((s) => s.length > 30) ?? [];
  const make = (platform: Platform, body: string, more: Partial<PostText> = {}) =>
    fitPost({ platform, title: a.title, body, script: null, hashtags: tags, image_concept: "Use the featured image of the article.", link_url: link(platform), ...more });
  return [
    make("instagram", `${a.title}\n\n${a.excerpt}\n\nFull story on levelvexa.com`),
    make("facebook", `${a.title}\n\n${a.excerpt}`),
    make("youtube", a.excerpt, {
      script: `[0-3 s] ${a.title}\n[3-20 s] ${a.excerpt}\n[20-50 s] ${sentences.slice(0, 3).join(" ")}\n[50-60 s] The full story and all sources are on LevelVexa. Link in the description.`,
      image_concept: "Thumbnail: the featured image of the article with a headline of 3 to 5 words.",
    }),
    make("x", a.title),
    make("pinterest", a.excerpt, { image_concept: "Vertical version of the featured image with the headline below it." }),
  ];
}

/**
 * Accepts AI texts only when they add nothing to the article: no new number, no stuffing, no bait.
 * Otherwise the plain version is used for this platform.
 */
export function checkAiPosts(ai: { platform: Platform; title: string; body: string; script: string | null; hashtags: string[]; image_concept: string }[], a: SocialArticle): { posts: PostText[]; replaced: string[] } {
  const known = [{ claim: `${a.title} ${a.excerpt} ${a.text} ${a.tags.join(" ")} ${a.category}`, quote: "", source_url: "" }];
  const replaced: string[] = [];
  const posts = templatePosts(a).map((plain) => {
    const t = ai.find((x) => x.platform === plain.platform);
    if (!t) return plain;
    const post = fitPost({ ...plain, title: t.title || plain.title, body: t.body.replace(/https?:\/\/\S+/g, "").trim(), script: t.script, hashtags: t.hashtags, image_concept: t.image_concept.slice(0, 1000) });
    // Time marks like [0-3 s] in the script are not facts
    const text = `${post.title} ${post.body} ${(post.script ?? "").replace(/\[[^\]]*\]/g, "")}`;
    const number = unsupportedNumbers(text, known)[0];
    const problem = number ? `the number ${number} is not in the article` : isStuffed(post.hashtags.join(" "), 1) ? "it repeats a hashtag" : postProblems(post)[0];
    if (!problem) return post;
    replaced.push(`${PLATFORMS[plain.platform].name}: ${problem}`);
    return plain;
  });
  return { posts, replaced };
}

/** Address that opens the platform with the text filled in, as far as the platform allows it. */
export function manualLink(p: PostText, imageUrl: string) {
  const e = encodeURIComponent;
  return PLATFORMS[p.platform].publishAt
    .replace("{url}", e(p.link_url))
    .replace("{text}", e(finalText(p)))
    .replace("{image}", e(imageUrl))
    .replace("{body}", e(finalText(p)));
}

/** The link an admin enters after publishing by hand must be on the right platform. */
export function isPostUrl(platform: Platform, raw: string) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    return u.protocol === "https:" && u.pathname.length > 1 && PLATFORMS[platform].hosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Everything needed to publish by hand, as a text file. */
export function downloadText(p: PostText, imageUrl: string) {
  const rule = PLATFORMS[p.platform];
  return [
    `LEVELVEXA: ${rule.name}`,
    ...(rule.titleMax ? ["", "TITLE", p.title] : []),
    "", rule.body.toUpperCase(), finalText(p),
    ...(p.script ? ["", "SCRIPT", p.script] : []),
    ...(p.image_concept ? ["", "IMAGE IDEA", p.image_concept] : []),
    "", "ARTICLE LINK", p.link_url, "", "PICTURE", imageUrl, "", "HOW TO PUBLISH", rule.how, "",
  ].join("\r\n");
}
