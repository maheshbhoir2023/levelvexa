/** RSS/Atom parsing. No imports, so `npm run test:news` can run this file directly. */

export type Lead = { title: string; url: string; publishedAt: string | null; via: string };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => safeChar(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const safeChar = (n: number) => (n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? null;

/** ISO date, or null when the text is not a real date. */
export function toIsoDate(text: string | null | undefined): string | null {
  if (!text) return null;
  const d = new Date(text.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function parseFeed(xml: string, via: string): Lead[] {
  const items = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? [];
  return items.flatMap((item) => {
    const title = decode(tag(item, "title") ?? "");
    const atomLink = item.match(/<link\b(?=[^>]*\brel=["']alternate["'])[^>]*\bhref=["']([^"']+)["']/i) ?? item.match(/<link\b[^>]*\bhref=["']([^"']+)["']/i);
    const url = decode(tag(item, "link") ?? atomLink?.[1] ?? "");
    const publishedAt = toIsoDate(decode(tag(item, "pubDate") ?? tag(item, "published") ?? tag(item, "updated") ?? tag(item, "dc:date") ?? ""));
    return title && /^https?:\/\//i.test(url) ? [{ title, url, publishedAt, via }] : [];
  });
}
