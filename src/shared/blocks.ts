// Article body block model (also used for Pages sections and mission logs).
import { z } from "zod";

export const ARTICLE_BLOCK_TYPES = [
  "heading", "text", "image", "gallery", "video", "quote", "scripture", "button", "divider", "callout", "table",
  "progressStats", "chart", "foodDiary", "reusable",
] as const;
export type ArticleBlockType = (typeof ARTICLE_BLOCK_TYPES)[number];

export interface ArticleBlock {
  id: string;
  type: ArticleBlockType;
  /** Semantic role, e.g. "biggestWin", "struggles", "gratitude" — lets newsletters import sections. */
  role?: string;
  props: Record<string, unknown>;
}

export const blockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(ARTICLE_BLOCK_TYPES),
  role: z.string().max(40).optional(),
  props: z.record(z.string(), z.unknown()),
});
export const bodySchema = z.array(blockSchema).max(500);

export const ARTICLE_BLOCK_LABELS: Record<ArticleBlockType, string> = {
  heading: "Heading",
  text: "Paragraph / rich text",
  image: "Image",
  gallery: "Image gallery",
  video: "Video embed",
  quote: "Quote",
  scripture: "Scripture (KJV)",
  button: "Button",
  divider: "Divider",
  callout: "Callout",
  table: "Table",
  progressStats: "Progress statistics",
  chart: "Weight chart",
  foodDiary: "Food diary",
  reusable: "Reusable block",
};

export function newBlockId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function defaultArticleBlock(type: ArticleBlockType): ArticleBlock {
  const id = newBlockId();
  const props: Record<ArticleBlockType, Record<string, unknown>> = {
    heading: { level: 2, text: "" },
    text: { html: "" },
    image: { mediaId: null, alt: "", caption: "" },
    gallery: { images: [] },
    video: { url: "", title: "" },
    quote: { text: "", cite: "" },
    scripture: { reference: "", text: "" },
    button: { label: "Learn more", href: "" },
    divider: {},
    callout: { tone: "info", title: "", html: "" },
    table: { header: true, rows: [["", ""], ["", ""]] },
    progressStats: { date: null, fields: ["current", "lost", "goalProgress", "day"] },
    chart: { range: "90" },
    foodDiary: { date: null },
    reusable: { reusableId: null },
  };
  return { id, type, props: props[type] };
}

export const PROGRESS_STAT_FIELDS: Record<string, string> = {
  day: "Operation day",
  start: "Starting weight",
  current: "Current weight",
  lost: "Total lost",
  goal: "Goal weight",
  goalProgress: "Goal progress",
  calories: "Calories",
  protein: "Protein",
  water: "Water",
  steps: "Steps",
  exercise: "Exercise minutes",
  sleep: "Sleep",
};

/** Plain text of a block list (for excerpts and newsletter plain text). */
export function blocksToPlain(blocks: ArticleBlock[]): string {
  const strip = (h: unknown) => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return blocks
    .map((b) => {
      const p = b.props as Record<string, unknown>;
      switch (b.type) {
        case "heading": return String(p.text ?? "");
        case "text": return strip(p.html);
        case "quote": return `"${p.text ?? ""}"${p.cite ? ` — ${p.cite}` : ""}`;
        case "scripture": return `"${p.text ?? ""}" — ${p.reference ?? ""} KJV`;
        case "callout": return [p.title, strip(p.html)].filter(Boolean).join(": ");
        default: return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}
