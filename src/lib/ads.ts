/** Fewer paragraphs than this around an ad would put too much advertising on a page. */
export const MIN_AFTER_AD = 3;

/** Splits article HTML after paragraph n, never inside a list, quote or link. Null when the article is too short for an ad. */
export function splitForAd(html: string, n: number): [string, string] | null {
  const ends: number[] = [];
  let depth = 0;
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*?(\/?)>/gi)) {
    const tag = m[2].toLowerCase();
    if (tag === "br" || tag === "hr" || tag === "img" || m[3]) continue;
    depth += m[1] ? -1 : 1;
    if (m[1] && tag === "p" && depth === 0) ends.push(m.index + m[0].length);
  }
  if (ends.length < n + MIN_AFTER_AD) return null;
  return [html.slice(0, ends[n - 1]), html.slice(ends[n - 1])];
}
