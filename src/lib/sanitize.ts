import sanitizeHtml from "sanitize-html";

/**
 * Article HTML is sanitized when it is saved AND when it is rendered.
 * Only simple formatting tags are kept; scripts, styles, iframes, event handlers
 * and javascript: links are removed.
 */
const options: sanitizeHtml.IOptions = {
  allowedTags: ["p", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "blockquote", "br", "hr", "code", "pre"],
  allowedAttributes: { a: ["href", "target", "rel"] },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
  transformTags: {
    h1: "h2",
    a: (tagName, attribs) => {
      const href = attribs.href ?? "";
      const external = /^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?levelvexa\.com/i.test(href);
      const attrs: Record<string, string> = { href };
      if (external) Object.assign(attrs, { target: "_blank", rel: "noopener noreferrer nofollow" });
      return { tagName: "a", attribs: attrs };
    },
  },
};

export function sanitizeArticleHtml(html: string) {
  return sanitizeHtml(html, options);
}

export function htmlToText(html: string) {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}
