import { describe, it, expect } from "vitest";
import { slotPhoto, galleryPhotos, DEFAULT_SETTINGS } from "@/lib/settings";
import { mediaSrcSet, mediaUrl, isMediaWidth } from "@/shared/media-url";
import { PERSONAL_PHOTOS } from "@/lib/seed/photos";
import { existsSync } from "node:fs";
import path from "node:path";

const photos = () => structuredClone(DEFAULT_SETTINGS.photos);

describe("photo slots", () => {
  it("returns nothing for an empty slot, so no placeholder is shown", () => {
    expect(slotPhoto(photos(), "founder")).toBeNull();
    expect(galleryPhotos(photos(), "family")).toEqual([]);
  });

  it("returns the photo, alt text and focal point for a filled slot", () => {
    const p = { ...photos(), marriageImageId: "abc", marriageImageAlt: "Us on the trail", marriageImageFocus: "40% 30%" };
    expect(slotPhoto(p, "marriage")).toEqual({ id: "abc", alt: "Us on the trail", focus: "40% 30%" });
  });
});

describe("responsive media URLs", () => {
  it("only offers the allowed widths", () => {
    expect(mediaUrl("x")).toBe("/media/x");
    expect(mediaUrl("x", 640)).toBe("/media/x?w=640");
    expect(mediaSrcSet("x", 640)).toBe("/media/x?w=320 320w, /media/x?w=480 480w, /media/x?w=640 640w");
    expect(isMediaWidth(640)).toBe(true);
    expect(isMediaWidth(999)).toBe(false);
  });
});

describe("personal photo import map", () => {
  it("points at files that exist and gives every photo a folder and alt text", () => {
    for (const p of PERSONAL_PHOTOS) {
      const key = p.key;
      expect(existsSync(path.join(process.cwd(), "Photos", p.file)), key).toBe(true);
      expect(p.alt.length, key).toBeGreaterThan(10);
      expect(p.folder, key).toBeTruthy();
    }
  });
});
