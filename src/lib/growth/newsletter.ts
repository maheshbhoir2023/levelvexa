import { z } from "zod";
import { site } from "@/data/site";
import { trackedLink } from "./social";

/** Newsletter content and the branded email. No secrets, no network. */

export const NEWSLETTER_NAME = { weekly: "LEVELVEXA GAMING WEEKLY", daily: "LEVELVEXA DAILY DIGEST" } as const;

export const releaseSchema = z.object({
  title: z.string().trim().min(2, "Write the name of the game.").max(120),
  date: z.string().trim().min(4, "Write the release date as the official source gives it.").max(60),
  platforms: z.string().trim().max(120).default(""),
  source: z.url({ protocol: /^https$/, error: "Add the link to the official announcement (https)." }).max(500),
});
export const contentSchema = z.object({
  intro: z.string().trim().max(1500).default(""),
  articles: z.array(z.uuid()).max(12).default([]),
  releases: z.array(releaseSchema).max(8).default([]),
  products: z.array(z.uuid()).max(6).default([]),
});
export type NewsletterContent = z.output<typeof contentSchema>;

export type LetterArticle = { id: string; slug: string; title: string; excerpt: string; category: string; image: string | null; imageAlt: string | null };
export type LetterProduct = { id: string; slug: string; name: string; note: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const C = { bg: "#06050a", panel: "#12101c", line: "#262039", ink: "#f4f2fb", mist: "#b9b4cc", neon: "#c77dff", volt: "#7db8ff" };
const FONT = "font-family:Inter,Segoe UI,Arial,sans-serif";

/**
 * Renders the email once. The result is frozen when the admin approves it. Placeholders:
 * {{unsubscribe}} and {{preferences}} are filled in for each reader, and the part between the
 * deals marks is removed for readers who did not agree to product offers.
 */
export function renderNewsletter(n: { kind: "weekly" | "daily"; subject: string; preheader: string; issueDate: string; content: NewsletterContent; articles: LetterArticle[]; products: LetterProduct[]; address: string }) {
  const campaign = `${n.kind}-${n.issueDate}`;
  const link = (path: string) => trackedLink(`${site.url}${path}`, "newsletter", "email", campaign);
  // Keeps the order chosen by the admin; anything that is no longer public is left out
  const articles = n.content.articles.flatMap((id) => n.articles.find((a) => a.id === id) ?? []);
  const products = n.content.products.flatMap((id) => n.products.find((p) => p.id === id) ?? []);
  const [lead, ...rest] = articles;
  const heading = (t: string) => `<tr><td style="padding:28px 28px 8px;${FONT};font-size:19px;font-weight:700;color:${C.ink}">${t}</td></tr>`;
  const a = (href: string, text: string, style: string) => `<a href="${esc(href)}" style="${style}">${esc(text)}</a>`;
  const story = (x: LetterArticle, big: boolean) => `<tr><td style="padding:${big ? "20px 28px 6px" : "10px 28px"}">
${big && x.image ? `<a href="${esc(link(`/news/${x.slug}`))}"><img src="${esc(`${site.url}/media/wide/${x.slug}.jpg`)}" alt="${esc(x.imageAlt || x.title)}" width="544" style="display:block;width:100%;height:auto;border:0;border-radius:12px;margin-bottom:14px"></a>` : ""}
<div style="${FONT};font-size:13px;color:${C.volt};margin-bottom:4px">${esc(x.category)}</div>
${a(link(`/news/${x.slug}`), x.title, `${FONT};font-size:${big ? 22 : 17}px;line-height:1.3;font-weight:700;color:${C.ink};text-decoration:none`)}
<div style="${FONT};font-size:15px;line-height:1.55;color:${C.mist};margin-top:6px">${esc(x.excerpt)}</div>
</td></tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(n.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(n.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${C.panel};border:1px solid ${C.line};border-radius:16px">
<tr><td style="padding:26px 28px 18px;border-bottom:3px solid ${C.neon}">
<div style="${FONT};font-size:22px;font-weight:800;color:${C.ink}">${NEWSLETTER_NAME[n.kind]}</div>
<div style="${FONT};font-size:14px;color:${C.mist};margin-top:4px">${esc(new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${n.issueDate}T00:00:00Z`)))}</div>
</td></tr>
${n.content.intro ? `<tr><td style="padding:22px 28px 0;${FONT};font-size:16px;line-height:1.6;color:${C.ink}">${esc(n.content.intro).replace(/\n+/g, "<br><br>")}</td></tr>` : ""}
${lead ? story(lead, true) : ""}
${rest.length ? heading(n.kind === "weekly" ? "Trending gaming stories" : "More stories") + rest.map((x) => story(x, false)).join("\n") : ""}
${
  n.content.releases.length
    ? heading("Upcoming game releases") +
      n.content.releases
        .map((r) => `<tr><td style="padding:8px 28px;${FONT};font-size:15px;line-height:1.5;color:${C.mist}"><b style="color:${C.ink}">${esc(r.title)}</b>: ${esc(r.date)}${r.platforms ? `, ${esc(r.platforms)}` : ""}. ${a(r.source, "Official source", `color:${C.volt}`)}</td></tr>`)
        .join("\n")
    : ""
}
<!--deals-->${
    products.length
      ? heading("Featured gaming deals") +
        products
          .map((p) => `<tr><td style="padding:8px 28px;${FONT};font-size:15px;line-height:1.5;color:${C.mist}">${a(link(`/store/product/${p.slug}`), p.name, `font-weight:700;color:${C.ink}`)}<br>${esc(p.note)}</td></tr>`)
          .join("\n") +
        `<tr><td style="padding:8px 28px;${FONT};font-size:13px;line-height:1.5;color:${C.mist}">Advertisement: the product pages have affiliate links. We may earn a commission, at no extra cost to you. Prices change, so please check them in the shop.</td></tr>`
      : ""
  }<!--/deals-->
<tr><td style="padding:26px 28px;border-top:1px solid ${C.line};${FONT};font-size:13px;line-height:1.6;color:${C.mist}">
You get this email because you subscribed on levelvexa.com and confirmed your address.<br>
<a href="{{unsubscribe}}" style="color:${C.volt}">Unsubscribe</a> &nbsp;|&nbsp; <a href="{{preferences}}" style="color:${C.volt}">Change your choices</a> &nbsp;|&nbsp; <a href="${site.url}/privacy-policy" style="color:${C.volt}">Privacy Policy</a><br>
${esc(n.address)}
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    NEWSLETTER_NAME[n.kind], "",
    ...(n.content.intro ? [n.content.intro, ""] : []),
    ...articles.flatMap((x) => [x.title, x.excerpt, link(`/news/${x.slug}`), ""]),
    ...(n.content.releases.length ? ["UPCOMING GAME RELEASES", ...n.content.releases.map((r) => `${r.title}: ${r.date}${r.platforms ? `, ${r.platforms}` : ""}. ${r.source}`), ""] : []),
    "<!--deals-->",
    ...(products.length ? ["FEATURED GAMING DEALS (advertisement, affiliate links)", ...products.flatMap((p) => [`${p.name}: ${p.note}`, link(`/store/product/${p.slug}`)]), ""] : []),
    "<!--/deals-->",
    "You get this email because you subscribed on levelvexa.com and confirmed your address.",
    "Unsubscribe: {{unsubscribe}}", "Change your choices: {{preferences}}", n.address,
  ].join("\n");

  return { html, text, articles: articles.length, products: products.length };
}

/** The email for one reader. */
export function personalize(content: string, r: { token: string; deals: boolean; newsletterId: string }) {
  const body = r.deals ? content.replace(/<!--\/?deals-->/g, "") : content.replace(/<!--deals-->[\s\S]*?<!--\/deals-->/g, "");
  return body.replaceAll("{{unsubscribe}}", `${site.url}/newsletter/unsubscribe?t=${r.token}&n=${r.newsletterId}`).replaceAll("{{preferences}}", `${site.url}/newsletter/preferences?t=${r.token}`);
}

/** One-click unsubscribe for mail programs (RFC 8058). */
export const unsubscribeHeaders = (r: { token: string; newsletterId: string }) => ({
  "List-Unsubscribe": `<${site.url}/api/newsletter/unsubscribe?t=${r.token}&n=${r.newsletterId}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

export function confirmationEmail(token: string) {
  const url = `${site.url}/newsletter/confirm?t=${token}`;
  const subject = "Please confirm your LevelVexa newsletter";
  return {
    subject,
    text: `Please confirm that you want the LevelVexa newsletter:\n${url}\n\nThe link works for 48 hours. If you did not sign up, ignore this email. You will not get any other email from us.`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="dark"><title>${subject}</title></head><body style="margin:0;background:${C.bg};padding:30px 12px"><table role="presentation" align="center" width="520" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;background:${C.panel};border:1px solid ${C.line};border-radius:16px"><tr><td style="padding:30px;${FONT};font-size:16px;line-height:1.6;color:${C.ink}"><div style="font-size:21px;font-weight:800">LEVELVEXA</div><p>Please confirm that you want the LevelVexa newsletter.</p><p><a href="${url}" style="display:inline-block;background:#8a2be2;color:#ffffff;font-weight:700;text-decoration:none;padding:13px 22px;border-radius:10px">Confirm my subscription</a></p><p style="font-size:14px;color:${C.mist}">The link works for 48 hours. If you did not sign up, ignore this email. You will not get any other email from us.</p></td></tr></table></body></html>`,
  };
}
