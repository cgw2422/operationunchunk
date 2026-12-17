// Newsletter block registry (client-safe). Drives the designer palette, settings panel,
// data resolution and the email renderer.
import { newBlockId } from "./blocks";

export type FieldKind = "text" | "textarea" | "rich" | "number" | "select" | "color" | "image" | "article" | "articles" | "date" | "toggle" | "url" | "video" | "images";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  options?: { value: string; label: string }[];
  hint?: string;
  articleTypes?: string[];
}

export interface BlockStyle {
  bg?: string;
  color?: string;
  accent?: string;
  paddingY?: number;
  paddingX?: number;
  align?: "left" | "center" | "right";
  border?: "none" | "top" | "bottom" | "box";
  hidden?: boolean;
}

export interface NewsletterBlock {
  id: string;
  type: NBType;
  props: Record<string, unknown>;
  style: BlockStyle;
  /** Resolved data (filled on refresh; frozen in the approval snapshot). */
  data?: Record<string, unknown> | null;
}

export type DataSource = "articles" | "day" | "week" | "glance" | "chart" | "video" | "media" | null;

export interface BlockDef {
  type: string;
  label: string;
  group: "Layout" | "Text" | "Articles" | "Progress" | "Life" | "Faith" | "Media" | "Future";
  description: string;
  renderer: "header" | "issueMeta" | "section" | "articles" | "glance" | "singleStat" | "progressBar" | "chart" | "statGrid" | "foodDiary" | "image" | "gallery" | "beforeAfter" | "scripture" | "video" | "button" | "divider" | "spacer" | "social" | "html" | "footer" | "sponsor" | "missionReport";
  source: DataSource;
  fields: FieldDef[];
  defaults: Record<string, unknown>;
  style?: BlockStyle;
  /** Role in a mission-log article body this block can import from. */
  importRole?: string;
  gatedBy?: string;
}

const C = { charcoal: "#20231E", green: "#556B2F", bone: "#F5F0E6", orange: "#F28C28", stone: "#A49B89", paper: "#FFFDF8" };
export const BRAND_COLORS = C;

const sectionFields: FieldDef[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "html", label: "Content", kind: "rich" },
  { key: "imageId", label: "Image (optional)", kind: "image" },
];
const dateField: FieldDef = { key: "date", label: "Date", kind: "date", hint: "Leave blank to use the latest published day." };
const articleSourceFields = (types?: string[]): FieldDef[] => [
  { key: "articleIds", label: "Articles", kind: "articles", articleTypes: types },
  { key: "buttonLabel", label: "Button text", kind: "text" },
  { key: "showImage", label: "Show images", kind: "toggle" },
  { key: "showExcerpt", label: "Show excerpts", kind: "toggle" },
];

const S = (heading: string, importRole?: string, accent = C.green, extra: Partial<BlockDef> = {}): Omit<BlockDef, "type" | "label" | "description" | "group"> => ({
  renderer: "section",
  source: null,
  fields: sectionFields,
  defaults: { heading, html: "", imageId: null },
  style: { accent },
  importRole,
  ...extra,
});

export const BLOCKS: BlockDef[] = [
  // Layout
  { type: "header", label: "Branded header", group: "Layout", description: "Logo, The Daily Unchunk, issue number, date and slogan.", renderer: "header", source: null, fields: [
      { key: "title", label: "Newsletter name", kind: "text" }, { key: "tagline", label: "Tagline", kind: "text" }, { key: "showIssue", label: "Show issue number & date", kind: "toggle" }, { key: "showArt", label: "Show mountain artwork", kind: "toggle" } ],
    defaults: { title: "The Daily Unchunk", tagline: "Less Chunk. More Life.", showIssue: true, showArt: true }, style: { bg: C.charcoal, color: C.bone, align: "center" } },
  { type: "issueMeta", label: "Issue number & date", group: "Layout", description: "A slim line with the issue number and publication date.", renderer: "issueMeta", source: null, fields: [{ key: "prefix", label: "Prefix", kind: "text" }], defaults: { prefix: "Issue" }, style: { align: "center" } },
  { type: "divider", label: "Divider", group: "Layout", description: "Horizontal rule.", renderer: "divider", source: null, fields: [], defaults: {}, style: { paddingY: 8 } },
  { type: "spacer", label: "Spacer", group: "Layout", description: "Vertical space.", renderer: "spacer", source: null, fields: [{ key: "height", label: "Height (px)", kind: "number" }], defaults: { height: 24 } },
  { type: "button", label: "Button", group: "Layout", description: "Email-safe call-to-action button.", renderer: "button", source: null, fields: [{ key: "label", label: "Button text", kind: "text" }, { key: "href", label: "Link", kind: "url" }], defaults: { label: "Visit the website", href: "" }, style: { align: "center" } },
  { type: "social", label: "Social links", group: "Layout", description: "Links to your social profiles (from Website Settings).", renderer: "social", source: null, fields: [{ key: "heading", label: "Heading", kind: "text" }], defaults: { heading: "Follow along" }, style: { align: "center" } },
  { type: "footer", label: "Newsletter footer", group: "Layout", description: "Website, social links, preferences and required unsubscribe information.", renderer: "footer", source: null, fields: [{ key: "note", label: "Footer note", kind: "textarea" }], defaults: { note: "You're receiving this because you joined The Daily Unchunk at operationunchunk.com." }, style: { bg: C.charcoal, color: C.bone, align: "center" } },

  // Text
  { type: "intro", label: "Personal introduction", group: "Text", description: "A short personal message from Cody.", ...S("", undefined), defaults: { heading: "", html: "<p>Hey friends,</p>", imageId: null } },
  { type: "richText", label: "Rich text", group: "Text", description: "Free-form text with an optional heading.", ...S("") },
  { type: "customHtml", label: "Custom HTML", group: "Text", description: "Sanitized, email-safe HTML. Scripts and forms are removed.", renderer: "html", source: null, fields: [{ key: "html", label: "HTML", kind: "textarea" }], defaults: { html: "" } },

  // Articles
  { type: "featuredArticle", label: "Featured article", group: "Articles", description: "One published article with image, excerpt and a Read Full Article button.", renderer: "articles", source: "articles", fields: [...articleSourceFields(), { key: "heading", label: "Section heading", kind: "text" }, { key: "titleOverride", label: "Display title (newsletter only)", kind: "text" }, { key: "excerptOverride", label: "Display excerpt (newsletter only)", kind: "textarea" }], defaults: { heading: "Today's Featured Story", articleIds: [], buttonLabel: "Read Full Article", showImage: true, showExcerpt: true, layout: "featured" } },
  { type: "articleGrid", label: "Article grid", group: "Articles", description: "Two-column grid of articles.", renderer: "articles", source: "articles", fields: [{ key: "heading", label: "Section heading", kind: "text" }, ...articleSourceFields()], defaults: { heading: "More from the journey", articleIds: [], buttonLabel: "Read more", showImage: true, showExcerpt: true, layout: "grid" } },
  { type: "articleList", label: "Article list", group: "Articles", description: "Compact list of article links.", renderer: "articles", source: "articles", fields: [{ key: "heading", label: "Section heading", kind: "text" }, ...articleSourceFields()], defaults: { heading: "Catch up", articleIds: [], buttonLabel: "Read", showImage: false, showExcerpt: false, layout: "list" } },
  { type: "missionLog", label: "Daily mission log", group: "Articles", description: "Feature a published Daily Mission Log.", renderer: "articles", source: "articles", fields: [{ key: "heading", label: "Section heading", kind: "text" }, ...articleSourceFields(["MISSION_LOG"])], defaults: { heading: "Today's Mission Log", articleIds: [], buttonLabel: "Read Today's Full Log", showImage: true, showExcerpt: true, layout: "featured" } },
  { type: "recipe", label: "Recipe", group: "Articles", description: "Feature a published recipe.", renderer: "articles", source: "articles", fields: [{ key: "heading", label: "Section heading", kind: "text" }, ...articleSourceFields(["RECIPE"])], defaults: { heading: "Recipe of the Day", articleIds: [], buttonLabel: "Get the Recipe", showImage: true, showExcerpt: true, layout: "featured" } },
  { type: "devotional", label: "Devotional article", group: "Faith", description: "Feature a published Faith for the Journey devotional.", renderer: "articles", source: "articles", fields: [{ key: "heading", label: "Section heading", kind: "text" }, ...articleSourceFields(["DEVOTIONAL"])], defaults: { heading: "Faith for the Journey", articleIds: [], buttonLabel: "Read the Devotional", showImage: true, showExcerpt: true, layout: "featured" } },

  // Progress
  { type: "missionReport", label: "Today's Mission Report", group: "Progress", description: "Day, weights, progress and the health stats you choose for a date, filled from your own tracking data. Unrecorded stats are marked.", renderer: "missionReport", source: null, fields: [{ key: "heading", label: "Heading", kind: "text" }], defaults: { heading: "Today's Mission Report", report: null } },
  { type: "missionGlance", label: "Mission at a Glance", group: "Progress", description: "Starting, current, total lost, goal progress and operation day.", renderer: "glance", source: "glance", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Mission at a Glance", date: null }, style: { bg: C.charcoal, color: C.bone } },
  { type: "statStart", label: "Starting weight", group: "Progress", description: "Single stat.", renderer: "singleStat", source: "glance", fields: [{ key: "label", label: "Label", kind: "text" }], defaults: { label: "Starting weight", stat: "start" }, style: { align: "center" } },
  { type: "statCurrent", label: "Current weight", group: "Progress", description: "Single stat.", renderer: "singleStat", source: "glance", fields: [{ key: "label", label: "Label", kind: "text" }, dateField], defaults: { label: "Current weight", stat: "current", date: null }, style: { align: "center" } },
  { type: "statLost", label: "Total weight lost", group: "Progress", description: "Single stat.", renderer: "singleStat", source: "glance", fields: [{ key: "label", label: "Label", kind: "text" }, dateField], defaults: { label: "Total lost", stat: "lost", date: null }, style: { align: "center", bg: C.green, color: "#FFFFFF" } },
  { type: "goalProgress", label: "Goal progress", group: "Progress", description: "Percent of the way to goal.", renderer: "singleStat", source: "glance", fields: [{ key: "label", label: "Label", kind: "text" }, dateField], defaults: { label: "Goal progress", stat: "goalProgress", date: null }, style: { align: "center" } },
  { type: "progressBar", label: "Progress bar", group: "Progress", description: "Email-safe progress bar toward goal.", renderer: "progressBar", source: "glance", fields: [{ key: "label", label: "Label", kind: "text" }, dateField], defaults: { label: "Mission progress", date: null } },
  { type: "weightChart", label: "Weight progress chart", group: "Progress", description: "Static chart image (generated PNG) of published weigh-ins.", renderer: "chart", source: "chart", fields: [{ key: "heading", label: "Heading", kind: "text" }, { key: "range", label: "Range", kind: "select", options: [{ value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }, { value: "all", label: "All time" }] }], defaults: { heading: "The Trend", range: "90" } },
  { type: "dailyStats", label: "Daily statistics", group: "Progress", description: "The approved numbers for one day.", renderer: "statGrid", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Daily Numbers", date: null, fields: ["weight", "calories", "protein", "water", "steps", "exercise"] } },
  { type: "weeklyStats", label: "Weekly statistics", group: "Progress", description: "Seven-day averages from published days.", renderer: "statGrid", source: "week", fields: [{ key: "heading", label: "Heading", kind: "text" }, { key: "date", label: "Week ending", kind: "date" }], defaults: { heading: "This Week", date: null, fields: ["weightChange", "avgCalories", "avgProtein", "avgWater", "avgSteps", "daysLogged"] } },
  { type: "nutritionSummary", label: "Nutrition summary", group: "Progress", description: "Calories and macros for a day.", renderer: "statGrid", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Nutrition", date: null, fields: ["calories", "protein", "carbs", "fat"] } },
  { type: "waterSummary", label: "Water summary", group: "Progress", description: "Water for a day.", renderer: "statGrid", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Hydration", date: null, fields: ["water"] } },
  { type: "activitySummary", label: "Activity summary", group: "Progress", description: "Steps and active minutes.", renderer: "statGrid", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Activity", date: null, fields: ["steps", "activeMinutes"] } },
  { type: "exerciseSummary", label: "Exercise summary", group: "Progress", description: "Workouts and exercise minutes.", renderer: "statGrid", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Exercise", date: null, fields: ["exercise", "exerciseList"] } },
  { type: "sleepSummary", label: "Sleep summary", group: "Progress", description: "Only shows if sleep was approved for that day.", renderer: "statGrid", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField], defaults: { heading: "Sleep", date: null, fields: ["sleep"] } },
  { type: "foodDiary", label: "Food diary", group: "Progress", description: "What I Ate — approved meals for a day.", renderer: "foodDiary", source: "day", fields: [{ key: "heading", label: "Heading", kind: "text" }, dateField, { key: "showNumbers", label: "Show calories/protein", kind: "toggle" }], defaults: { heading: "What I Ate", date: null, showNumbers: true } },
  { type: "mealPhoto", label: "Meal photograph", group: "Media", description: "A public meal photo with caption.", renderer: "image", source: "media", fields: [{ key: "imageId", label: "Photo", kind: "image" }, { key: "caption", label: "Caption", kind: "text" }], defaults: { imageId: null, caption: "" } },
  { type: "progressPhoto", label: "Progress photograph", group: "Media", description: "A progress photo that has been approved for public use.", renderer: "image", source: "media", fields: [{ key: "imageId", label: "Approved public photo", kind: "image" }, { key: "caption", label: "Caption", kind: "text" }], defaults: { imageId: null, caption: "" } },
  { type: "beforeAfter", label: "Before & after", group: "Media", description: "Two approved photos side by side.", renderer: "beforeAfter", source: "media", fields: [{ key: "beforeId", label: "Before photo", kind: "image" }, { key: "beforeLabel", label: "Before label", kind: "text" }, { key: "afterId", label: "After photo", kind: "image" }, { key: "afterLabel", label: "After label", kind: "text" }], defaults: { beforeId: null, afterId: null, beforeLabel: "Day 1", afterLabel: "Today" } },

  // Life
  { type: "milestone", label: "Milestone", group: "Life", description: "Celebrate a milestone.", ...S("Milestone Unlocked", "milestone", C.orange) },
  { type: "nsv", label: "Non-scale victory", group: "Life", description: "A win that isn't on the scale.", ...S("Non-Scale Victory", "nsv", C.green) },
  { type: "familyMoments", label: "Family moments", group: "Life", description: "Family and Life highlights.", ...S("Family and Life", "family", C.green) },
  { type: "biggestWin", label: "Today's biggest win", group: "Life", description: "The day's biggest victory.", ...S("Today's Biggest Win", "biggestWin", C.orange) },
  { type: "struggles", label: "Today's struggles", group: "Life", description: "Keeping It Real — honest struggles.", ...S("Keeping It Real", "struggles", C.stone) },
  { type: "reflection", label: "Personal reflection", group: "Life", description: "What I learned.", ...S("What I Learned", "lesson", C.green) },
  { type: "gratitude", label: "Gratitude", group: "Life", description: "What I'm thankful for.", ...S("Grateful For", "gratitude", C.green) },
  { type: "tomorrowGoals", label: "Tomorrow's goals", group: "Life", description: "Tomorrow's Mission.", ...S("Tomorrow's Mission", "tomorrow", C.charcoal) },

  // Faith
  { type: "scripture", label: "Scripture quotation", group: "Faith", description: "A KJV verse.", renderer: "scripture", source: null, fields: [{ key: "reference", label: "Reference", kind: "text" }, { key: "text", label: "Verse text (KJV)", kind: "textarea" }], defaults: { reference: "1 Corinthians 10:31", text: "Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God." }, style: { bg: C.green, color: "#FFFFFF", align: "center" } },
  { type: "faithReflection", label: "Faith reflection", group: "Faith", description: "Short devotional / personal reflection.", ...S("Faith for the Journey", "faith", C.green) },

  // Media
  { type: "image", label: "Image", group: "Media", description: "Image from the public media library.", renderer: "image", source: "media", fields: [{ key: "imageId", label: "Image", kind: "image" }, { key: "caption", label: "Caption", kind: "text" }, { key: "href", label: "Link (optional)", kind: "url" }], defaults: { imageId: null, caption: "", href: "" } },
  { type: "gallery", label: "Image gallery", group: "Media", description: "Two-up grid of images.", renderer: "gallery", source: "media", fields: [{ key: "imageIds", label: "Images", kind: "images" }, { key: "caption", label: "Caption", kind: "text" }], defaults: { imageIds: [], caption: "" } },
  { type: "video", label: "Video thumbnail", group: "Media", description: "Thumbnail linking to a video.", renderer: "video", source: "video", fields: [{ key: "heading", label: "Heading", kind: "text" }, { key: "videoIds", label: "Videos", kind: "video" }], defaults: { heading: "Latest Videos", videoIds: [] } },

  // Future (gated)
  { type: "sponsorship", label: "Sponsorship (future)", group: "Future", description: "Sponsor message. Disabled until the sponsorship feature flag is on.", renderer: "sponsor", source: null, gatedBy: "newsletter_sponsorship_blocks", fields: [{ key: "sponsor", label: "Sponsor name", kind: "text" }, { key: "html", label: "Message", kind: "rich" }, { key: "imageId", label: "Logo", kind: "image" }, { key: "href", label: "Link", kind: "url" }], defaults: { sponsor: "", html: "", imageId: null, href: "" } },
  { type: "advertisement", label: "Advertisement (future)", group: "Future", description: "Ad slot. Disabled until the sponsorship feature flag is on.", renderer: "sponsor", source: null, gatedBy: "newsletter_sponsorship_blocks", fields: [{ key: "sponsor", label: "Advertiser", kind: "text" }, { key: "html", label: "Message", kind: "rich" }, { key: "imageId", label: "Image", kind: "image" }, { key: "href", label: "Link", kind: "url" }], defaults: { sponsor: "", html: "", imageId: null, href: "" } },
];

export type NBType = string;
export const BLOCK_MAP: Record<string, BlockDef> = Object.fromEntries(BLOCKS.map((b) => [b.type, b]));

export function makeBlock(type: string, overrides: Record<string, unknown> = {}, style: BlockStyle = {}): NewsletterBlock {
  const def = BLOCK_MAP[type];
  if (!def) throw new Error(`Unknown newsletter block: ${type}`);
  return { id: newBlockId(), type, props: structuredClone({ ...def.defaults, ...overrides }), style: { ...(def.style ?? {}), ...style }, data: null };
}

export const STYLE_FIELDS: { key: keyof BlockStyle; label: string; kind: "color" | "number" | "select" | "toggle"; options?: { value: string; label: string }[] }[] = [
  { key: "bg", label: "Background", kind: "color" },
  { key: "color", label: "Text color", kind: "color" },
  { key: "accent", label: "Accent color", kind: "color" },
  { key: "paddingY", label: "Vertical padding", kind: "number" },
  { key: "paddingX", label: "Horizontal padding", kind: "number" },
  { key: "align", label: "Alignment", kind: "select", options: [{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }] },
  { key: "border", label: "Border", kind: "select", options: [{ value: "none", label: "None" }, { value: "top", label: "Top" }, { value: "bottom", label: "Bottom" }, { value: "box", label: "Box" }] },
  { key: "hidden", label: "Hide this block", kind: "toggle" },
];

export const PALETTE_SWATCHES = [C.charcoal, C.green, C.bone, C.orange, C.stone, C.paper, "#FFFFFF"];

export function utmUrl(url: string, campaign: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set("utm_source", "newsletter");
    u.searchParams.set("utm_medium", "email");
    u.searchParams.set("utm_campaign", campaign);
    return u.toString();
  } catch {
    return url;
  }
}

export function issueCampaign(issueNumber: number): string {
  return `daily-unchunk-${String(issueNumber).padStart(3, "0")}`;
}
