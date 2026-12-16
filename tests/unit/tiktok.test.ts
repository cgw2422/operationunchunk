import { describe, it, expect } from "vitest";
import { parseTikTokProfile } from "@/shared/video";

describe("TikTok creator profile URLs", () => {
  it("accepts profile links and returns the canonical URL", () => {
    expect(parseTikTokProfile("https://www.tiktok.com/@operationunchunk")).toEqual({ username: "operationunchunk", url: "https://www.tiktok.com/@operationunchunk" });
    expect(parseTikTokProfile(" https://tiktok.com/@op.un_chunk/ ")?.url).toBe("https://www.tiktok.com/@op.un_chunk");
  });
  it("rejects anything that isn't a profile", () => {
    for (const u of ["", "http://www.tiktok.com/@a1", "https://www.tiktok.com/@operationunchunk/video/7300000000000000000", "https://evil.com/@operationunchunk", "https://www.tiktok.com.evil.com/@x1", "https://www.tiktok.com/@<script>", "javascript:alert(1)"])
      expect(parseTikTokProfile(u)).toBeNull();
  });
});
