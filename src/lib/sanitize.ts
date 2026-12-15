import sanitizeHtml from "sanitize-html";

/** Rich text from the article/newsletter editors. */
export function sanitizeRich(html: string): string {
  return sanitizeHtml(html || "", {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "code", "span"],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: (tag, attribs) => ({ tagName: "a", attribs: { ...attribs, rel: "noopener noreferrer" } }),
    },
  });
}

/** Custom HTML newsletter block: email-safe subset, no scripts, no event handlers, no forms. */
export function sanitizeEmailHtml(html: string): string {
  return sanitizeHtml(html || "", {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "table", "tbody", "thead", "tr", "td", "th", "center", "font", "h1", "h2", "span"]),
    allowedAttributes: {
      "*": ["style", "align", "width", "height", "bgcolor", "valign", "class"],
      a: ["href", "target", "rel", "style"],
      img: ["src", "alt", "width", "height", "style"],
      td: ["colspan", "rowspan", "style", "align", "width", "bgcolor", "valign"],
      table: ["role", "cellpadding", "cellspacing", "border", "width", "style", "align", "bgcolor"],
    },
    allowedSchemes: ["https", "mailto"],
  });
}

export function stripHtml(html: string): string {
  return sanitizeHtml(html || "", { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}

export function escapeHtml(s: string): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
