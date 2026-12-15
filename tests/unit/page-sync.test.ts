import { describe, it, expect } from "vitest";
import { syncPageSections, DEFAULT_PAGES } from "@/lib/seed/pages";

const tpl = (key: string) => DEFAULT_PAGES.find((p) => p.key === key)!.sections as { id: string; heading: string; body?: string }[];

describe("page template sync", () => {
  it("never changes anything the founder wrote", () => {
    const written = [
      { id: "intro", heading: "My own heading", body: "<p>My words.</p>", imageLayout: "left" },
      { id: "struggles", heading: "My struggles with weight", body: "<p>Already written.</p>" },
    ];
    const out = syncPageSections("my-journey", written)!;
    const intro = out.find((s) => s.id === "intro")!;
    expect(intro.heading).toBe("My own heading");
    expect(intro.body).toBe("<p>My words.</p>");
    expect(intro.imageLayout).toBe("left");
    // A written section keeps its old heading; only empty ones are renamed.
    expect(out.find((s) => s.id === "struggles")!.heading).toBe("My struggles with weight");
  });

  it("renames empty sections that still carry an old default heading", () => {
    const out = syncPageSections("my-journey", [{ id: "struggles", heading: "My struggles with weight", body: "" }])!;
    expect(out.find((s) => s.id === "struggles")!.heading).toBe("My history with weight loss");
  });

  it("adds missing template sections in template order and keeps custom sections", () => {
    const out = syncPageSections("my-journey", [{ id: "intro", heading: "Hi", body: "" }, { id: "custom", heading: "Mine", body: "<p>x</p>" }])!;
    const ids = out.map((s) => s.id);
    for (const t of tpl("my-journey")) expect(ids).toContain(t.id);
    expect(ids).toContain("custom");
    expect(ids.indexOf("intro")).toBeLessThan(ids.indexOf("background"));
  });

  it("returns null when a page is already up to date", () => {
    expect(syncPageSections("my-why", tpl("my-why").map((s) => ({ ...s })))).toBeNull();
  });

  it("adds the privacy providers section without touching edited sections", () => {
    const edited = tpl("privacy").filter((s) => s.id !== "providers").map((s) => ({ ...s, body: s.id === "collect" ? "<p>Edited by a lawyer</p>" : s.body }));
    const out = syncPageSections("privacy", edited)!;
    expect(out.map((s) => s.id)).toContain("providers");
    expect(out.find((s) => s.id === "collect")!.body).toBe("<p>Edited by a lawyer</p>");
  });

  it("leaves pages outside the synced set alone", () => {
    expect(syncPageSections("terms", [])).toBeNull();
  });
});
