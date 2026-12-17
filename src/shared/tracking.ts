// Client-safe definitions of the simple tracking entry types. Server-side mapping lives in
// src/lib/tracking/entries.ts.

export type Category =
  | "weight" | "measurements" | "nutrition" | "water" | "activity" | "workouts" | "sleep" | "health"
  | "mood" | "habits" | "photos" | "faith" | "journal" | "family" | "milestones";

export const CATEGORIES: { key: Category; label: string; sensitive?: boolean }[] = [
  { key: "weight", label: "Weight" },
  { key: "measurements", label: "Body measurements", sensitive: true },
  { key: "nutrition", label: "Nutrition" },
  { key: "water", label: "Water" },
  { key: "activity", label: "Activity & steps" },
  { key: "workouts", label: "Workouts" },
  { key: "sleep", label: "Sleep", sensitive: true },
  { key: "health", label: "Health (BP, heart rate, glucose, notes)", sensitive: true },
  { key: "mood", label: "Mood & energy", sensitive: true },
  { key: "habits", label: "Habits" },
  { key: "photos", label: "Progress photos", sensitive: true },
  { key: "faith", label: "Faith (scripture, prayer, Bible reading, gratitude)", sensitive: true },
  { key: "journal", label: "Journal", sensitive: true },
  { key: "family", label: "Family moments & non-scale victories" },
  { key: "milestones", label: "Milestones" },
];

export type FieldType = "number" | "weight" | "length" | "volume" | "distance" | "text" | "textarea" | "select" | "date" | "time" | "datetime" | "toggle" | "rating" | "minutes";

export interface EntryField {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  hint?: string;
  placeholder?: string;
  showIf?: { field: string; in: string[] };
}

export interface EntryTypeDef {
  kind: EntryKind;
  label: string;
  plural: string;
  category: Category;
  fields: EntryField[];
  /** Has a single date (localDate) + optional time. */
  dated: "datetime" | "date";
}

export type EntryKind =
  | "weight" | "measurement" | "water" | "activity" | "sleep" | "health" | "mood"
  | "gratitude" | "prayer" | "bible" | "journal" | "moment" | "milestone";

const MEASUREMENT_TYPES = [
  ["waist", "Waist"], ["chest", "Chest"], ["neck", "Neck"], ["hips", "Hips"], ["upper_arm", "Upper arm"], ["forearm", "Forearm"],
  ["thigh", "Thigh"], ["calf", "Calf"], ["body_fat", "Body fat %"], ["custom", "Custom…"],
] as const;
export const MEASUREMENT_LABELS: Record<string, string> = Object.fromEntries(MEASUREMENT_TYPES);

export const ACTIVITY_TYPES = [
  ["steps", "Daily steps"], ["walking", "Walking"], ["hiking", "Hiking"], ["cycling", "Cycling"], ["outdoor", "Outdoor activity"],
  ["family", "Family activity"], ["yard_work", "Yard work"], ["swimming", "Swimming"], ["sports", "Sports"], ["custom", "Other"],
] as const;
export const ACTIVITY_LABELS: Record<string, string> = Object.fromEntries(ACTIVITY_TYPES);

export const HEALTH_KINDS = [
  ["BLOOD_PRESSURE", "Blood pressure"], ["RESTING_HEART_RATE", "Resting heart rate"], ["BLOOD_GLUCOSE", "Blood glucose"], ["BLOOD_KETONES", "Blood ketones"],
  ["MEDICATION_NOTE", "Medication note"], ["APPOINTMENT_NOTE", "Medical appointment note"], ["GENERAL_NOTE", "General health note"],
] as const;
export const HEALTH_LABELS: Record<string, string> = Object.fromEntries(HEALTH_KINDS);

export const JOURNAL_PROMPTS = [
  "What went well today?",
  "What was difficult?",
  "What did I learn?",
  "What am I thankful for?",
  "What is God teaching me?",
  "What was today's biggest victory?",
  "What am I working toward tomorrow?",
  "What memories did I make today?",
  "General thoughts",
];

export const JOURNAL_KINDS = [
  ["DAILY", "Daily journal"], ["SPIRITUAL_REFLECTION", "What God is teaching me"], ["TESTIMONY", "Personal testimony"], ["LESSON", "Lesson learned"],
] as const;

const opts = (a: readonly (readonly [string, string])[]) => a.map(([value, label]) => ({ value, label }));
const rating = (name: string, label: string): EntryField => ({ name, label, type: "rating", min: 1, max: 5 });
const notes: EntryField = { name: "notes", label: "Notes", type: "textarea" };

export const ENTRY_TYPES: Record<EntryKind, EntryTypeDef> = {
  weight: { kind: "weight", label: "Weight", plural: "Weigh-ins", category: "weight", dated: "datetime", fields: [{ name: "weight", label: "Weight", type: "weight", required: true, min: 20, max: 1500, step: 0.1 }, notes] },
  measurement: {
    kind: "measurement", label: "Measurement", plural: "Measurements", category: "measurements", dated: "datetime",
    fields: [
      { name: "type", label: "Measurement", type: "select", required: true, options: opts(MEASUREMENT_TYPES) },
      { name: "customName", label: "Custom name", type: "text", showIf: { field: "type", in: ["custom"] } },
      { name: "value", label: "Value", type: "length", required: true, min: 0.1, max: 400, step: 0.1, hint: "Body fat is entered as a percentage." },
      notes,
    ],
  },
  water: { kind: "water", label: "Water", plural: "Water", category: "water", dated: "datetime", fields: [{ name: "amount", label: "Amount", type: "volume", required: true, min: 1, max: 5000 }] },
  activity: {
    kind: "activity", label: "Activity", plural: "Activities", category: "activity", dated: "datetime",
    fields: [
      { name: "activityType", label: "Type", type: "select", required: true, options: opts(ACTIVITY_TYPES) },
      { name: "title", label: "Title", type: "text", placeholder: "e.g. Creek walk with the boy" },
      { name: "steps", label: "Steps", type: "number", min: 0, max: 200000 },
      { name: "distance", label: "Distance", type: "distance", min: 0, max: 500, step: 0.01 },
      { name: "durationMin", label: "Duration (minutes)", type: "minutes", min: 0, max: 1440 },
      { name: "activeMinutes", label: "Active minutes", type: "minutes", min: 0, max: 1440 },
      { name: "isFamily", label: "Family activity", type: "toggle" },
      notes,
    ],
  },
  sleep: {
    kind: "sleep", label: "Sleep", plural: "Sleep", category: "sleep", dated: "date",
    fields: [
      { name: "bedtime", label: "Bedtime", type: "time" },
      { name: "wakeTime", label: "Wake time", type: "time" },
      { name: "durationMin", label: "Total sleep (minutes)", type: "minutes", min: 0, max: 1440, hint: "Leave blank to calculate from bedtime and wake time." },
      rating("quality", "Sleep quality"),
      { name: "cpapUsed", label: "Used CPAP", type: "toggle" },
      { name: "cpapHours", label: "CPAP hours", type: "number", min: 0, max: 24, step: 0.1, showIf: { field: "cpapUsed", in: ["on"] } },
      notes,
    ],
  },
  health: {
    kind: "health", label: "Health entry", plural: "Health", category: "health", dated: "datetime",
    fields: [
      { name: "kind", label: "Type", type: "select", required: true, options: opts(HEALTH_KINDS) },
      { name: "systolic", label: "Systolic", type: "number", min: 40, max: 300, showIf: { field: "kind", in: ["BLOOD_PRESSURE"] } },
      { name: "diastolic", label: "Diastolic", type: "number", min: 20, max: 200, showIf: { field: "kind", in: ["BLOOD_PRESSURE"] } },
      { name: "pulse", label: "Pulse / heart rate (bpm)", type: "number", min: 20, max: 250, showIf: { field: "kind", in: ["BLOOD_PRESSURE", "RESTING_HEART_RATE"] } },
      { name: "value", label: "Glucose", type: "number", min: 1, max: 1000, step: 0.1, hint: "mg/dL (typical) or mmol/L — choose the unit below.", showIf: { field: "kind", in: ["BLOOD_GLUCOSE"] } },
      { name: "ketones", label: "Ketones (mmol/L)", type: "number", min: 0, max: 20, step: 0.1, showIf: { field: "kind", in: ["BLOOD_KETONES"] } },
      { name: "unit", label: "Glucose unit", type: "select", options: [{ value: "mg/dL", label: "mg/dL" }, { value: "mmol/L", label: "mmol/L" }], showIf: { field: "kind", in: ["BLOOD_GLUCOSE"] } },
      { name: "text", label: "Notes", type: "textarea" },
    ],
  },
  mood: {
    kind: "mood", label: "Mood check-in", plural: "Mood & energy", category: "mood", dated: "datetime",
    fields: [rating("mood", "Mood"), rating("energy", "Energy"), rating("hunger", "Hunger"), rating("stress", "Stress"), rating("motivation", "Motivation"), rating("wellbeing", "General well-being"), notes],
  },
  gratitude: { kind: "gratitude", label: "Gratitude", plural: "Gratitude", category: "faith", dated: "date", fields: [{ name: "content", label: "What I'm thankful for", type: "textarea", required: true }] },
  prayer: {
    kind: "prayer", label: "Prayer", plural: "Prayer journal", category: "faith", dated: "date",
    fields: [
      { name: "content", label: "Prayer", type: "textarea", required: true },
      { name: "category", label: "Category (optional)", type: "text", placeholder: "Family, health, thanksgiving…" },
      { name: "isRequest", label: "This is a prayer request", type: "toggle" },
      { name: "answered", label: "Answered", type: "toggle" },
      { name: "answerNote", label: "How it was answered", type: "textarea", showIf: { field: "answered", in: ["on"] } },
    ],
  },
  bible: {
    kind: "bible", label: "Bible reading", plural: "Bible reading", category: "faith", dated: "date",
    fields: [
      { name: "book", label: "Book", type: "text", required: true, placeholder: "e.g. Philippians" },
      { name: "chapter", label: "Chapter", type: "number", required: true, min: 1, max: 150 },
      { name: "verseStart", label: "From verse", type: "number", min: 1, max: 200 },
      { name: "verseEnd", label: "To verse", type: "number", min: 1, max: 200 },
      { name: "planName", label: "Reading plan (optional)", type: "text" },
      notes,
    ],
  },
  journal: {
    kind: "journal", label: "Journal entry", plural: "Journal", category: "journal", dated: "date",
    fields: [
      { name: "kind", label: "Type", type: "select", options: opts(JOURNAL_KINDS) },
      { name: "prompt", label: "Prompt", type: "select", options: JOURNAL_PROMPTS.map((p) => ({ value: p, label: p })) },
      { name: "title", label: "Title (optional)", type: "text" },
      { name: "content", label: "Entry", type: "textarea", required: true },
      { name: "scriptureRef", label: "Scripture connection (optional)", type: "text", placeholder: "e.g. Romans 12:1" },
    ],
  },
  moment: {
    kind: "moment", label: "Moment", plural: "Family & victories", category: "family", dated: "date",
    fields: [
      { name: "kind", label: "Type", type: "select", required: true, options: [{ value: "NON_SCALE_VICTORY", label: "Non-scale victory" }, { value: "FAMILY_ACTIVITY", label: "Family activity / memory" }] },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "description", label: "What happened", type: "textarea" },
      { name: "category", label: "Category", type: "select", options: opts([["adventure", "Family adventure"], ["father_son", "Father-son activity"], ["outdoors", "Outdoor trip"], ["memory", "Making memories"], ["mobility", "Improved mobility"], ["stamina", "Increased stamina"], ["clothing", "Clothing milestone"], ["first", "Did something I used to struggle with"], ["accomplishment", "Personal accomplishment"], ["other", "Other"]]) },
      { name: "videoUrl", label: "Video link (optional)", type: "text", placeholder: "https://" },
    ],
  },
  milestone: {
    kind: "milestone", label: "Milestone", plural: "Milestones", category: "milestones", dated: "date",
    fields: [
      { name: "kind", label: "Type", type: "select", required: true, options: [{ value: "WEIGHT", label: "Weight milestone" }, { value: "NON_SCALE", label: "Non-scale milestone" }, { value: "CUSTOM", label: "Personal milestone" }] },
      { name: "title", label: "Title", type: "text", required: true, placeholder: "e.g. First 10 pounds" },
      { name: "targetWeight", label: "Target weight (optional)", type: "weight", min: 20, max: 1500, step: 0.1, showIf: { field: "kind", in: ["WEIGHT"] } },
      { name: "description", label: "Description", type: "textarea" },
      { name: "achieved", label: "Achieved", type: "toggle" },
    ],
  },
};
