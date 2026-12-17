import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, upgradeLegacySettings } from "@/lib/settings";

describe("upgradeLegacySettings", () => {
  it("moves saved old defaults to the current wording", () => {
    const h = upgradeLegacySettings("homepage", { joinCta: "Join the Mission — Free", signupTitle: "Join the Mission", logTitle: "Latest Mission Log" });
    expect(h.joinCta).toBe("Get The Daily UnChunk");
    expect(h.signupTitle).toBe("The Daily UnChunk");
    expect(h.logTitle).toBe("Latest Mission Update");
    expect(upgradeLegacySettings("newsletter", { buttonLabel: "Join the Mission", title: "The Daily Unchunk" })).toMatchObject({ buttonLabel: "Subscribe for Free", title: "The Daily UnChunk" });
  });
  it("keeps text the owner wrote", () => {
    expect(upgradeLegacySettings("homepage", { joinCta: "Sign me up" }).joinCta).toBe("Sign me up");
    expect(upgradeLegacySettings("menu", { joinLabel: "Hop on" }).joinLabel).toBe("Hop on");
  });
  it("adds The Daily UnChunk to a saved menu that has no newsletter link, once", () => {
    const items = DEFAULT_SETTINGS.menu.items.filter((i) => i.href !== "/newsletter");
    const m = upgradeLegacySettings("menu", { items, joinLabel: "Join Free" });
    expect(m.joinLabel).toBe("Subscribe Free");
    expect((m.items as { href: string }[]).filter((i) => i.href === "/newsletter")).toHaveLength(1);
    const again = upgradeLegacySettings("menu", m);
    expect((again.items as { href: string }[]).filter((i) => i.href === "/newsletter")).toHaveLength(1);
  });
});
