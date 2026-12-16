import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import * as issues from "@/lib/newsletter/issues";
import { resolveBlocks } from "@/lib/newsletter/resolve";
import { makeBlock } from "@/shared/newsletter";
import { resetDb } from "./helpers";

let founderId: string;
beforeAll(async () => { founderId = (await resetDb()).id; });
afterAll(async () => { await db.$disconnect(); });

async function article(status: "DRAFT" | "PUBLISHED", slug: string) {
  return db.article.create({ data: { title: `Article ${slug}`, slug, authorId: founderId, status, publishedAt: status === "PUBLISHED" ? new Date(Date.now() - 1000) : null } });
}

describe("newsletter issue lifecycle", () => {
  it("numbers issues sequentially and independently of day numbers", async () => {
    const a = await issues.createIssue(founderId);
    const b = await issues.createIssue(founderId);
    expect([a.issueNumber, b.issueNumber]).toEqual([1, 2]);
    expect(a.utmCampaign).toBe("daily-unchunk-001");
    await expect(issues.deleteIssue(founderId, a.id)).rejects.toThrow(/newest/);
    await issues.deleteIssue(founderId, b.id);
    const c = await issues.createIssue(founderId);
    expect(c.issueNumber).toBe(2);
  });

  it("blocks approval when an article isn't published, then freezes an immutable snapshot", async () => {
    const draft = await article("DRAFT", "not-live-yet");
    const issue = await issues.createIssue(founderId);
    const block = makeBlock("featuredArticle", { articleIds: [draft.id] });
    const input = { title: "T", subject: "Subject", previewText: null, issueDate: "2026-12-15", coverImageId: null, blocks: [makeBlock("header"), block] };
    await issues.saveIssue(founderId, issue.id, input);
    await expect(issues.approveIssue(founderId, issue.id, { confirmReviewed: true })).rejects.toThrow(/isn't published/);

    await db.article.update({ where: { id: draft.id }, data: { status: "PUBLISHED", publishedAt: new Date(Date.now() - 1000) } });
    await expect(issues.approveIssue(founderId, issue.id, { confirmReviewed: false })).rejects.toThrow(/reviewed/);
    await issues.approveIssue(founderId, issue.id, { confirmReviewed: true });
    const approved = await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } });
    expect(approved.status).toBe("APPROVED");
    expect(approved.html).toContain("utm_campaign=daily-unchunk-");
    expect(approved.text).toContain("Article not-live-yet");

    // Locked: edits are refused until reopened.
    await expect(issues.saveIssue(founderId, issue.id, input)).rejects.toThrow(/locked/);
    // Later changes to the article don't alter the approved email.
    await db.article.update({ where: { id: draft.id }, data: { title: "Renamed later" } });
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).html).not.toContain("Renamed later");
  });

  it("never marks SENT without explicit confirmation", async () => {
    const issue = await db.newsletterIssue.findFirstOrThrow({ where: { status: "APPROVED" } });
    await expect(issues.confirmSent(founderId, issue.id, { confirmation: "yes" })).rejects.toThrow(/Type SENT/);
    await expect(issues.confirmSent(founderId, issue.id, { confirmation: "SENT", externalUrl: "http://insecure" })).rejects.toThrow(/https/);
    await issues.confirmSent(founderId, issue.id, { confirmation: "sent", externalUrl: "https://example.com/p/1" });
    const sent = await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } });
    expect(sent.status).toBe("SENT");
    expect(sent.sentConfirmedBy).toBe(founderId);
    await expect(issues.reopenIssue(founderId, issue.id)).rejects.toThrow(/permanent/);
  });

  it("refuses Beehiiv drafts when Beehiiv isn't set up", async () => {
    const issue = await db.newsletterIssue.findFirstOrThrow({ where: { status: "SENT" } });
    await expect(issues.syncBeehiivDraft(founderId, issue.id)).rejects.toThrow(/isn't set up/);
  });
});

describe("newsletter data resolution uses public data only", () => {
  it("rejects private photos and has no data before anything is published", async () => {
    const priv = await db.mediaAsset.create({ data: { ownerId: founderId, visibility: "PRIVATE", kind: "progress_photo", storageKey: "private/x.jpg", mimeType: "image/jpeg", sizeBytes: 1 } });
    const { blocks, problems } = await resolveBlocks([makeBlock("image", { imageId: priv.id }), makeBlock("missionGlance"), makeBlock("dailyStats")], { issueNumber: 9, issueDate: "2026-12-15", campaign: "daily-unchunk-009" });
    expect(problems.some((p) => p.level === "blocker" && /isn't public/.test(p.message))).toBe(true);
    expect((blocks[0].data as { urls: Record<string, string> }).urls).toEqual({});
    expect(blocks[1].data).toBeNull();
    expect(blocks[2].data).toBeNull();
  });
  it("keeps future sponsorship blocks disabled unless the flag is on", async () => {
    const { problems } = await resolveBlocks([makeBlock("sponsorship")], { issueNumber: 9, issueDate: "2026-12-15", campaign: "x" });
    expect(problems.some((p) => p.level === "blocker" && /future feature/.test(p.message))).toBe(true);
  });
});

describe("development sample content in newsletters", () => {
  it("a real issue can't include a development sample article; a sample issue can, but is never sent", async () => {
    const sample = await db.article.create({ data: { title: "[Sample] Seed article", slug: "seed-sample-article", authorId: founderId, status: "PUBLISHED", publishedAt: new Date(Date.now() - 1000), isDevSeed: true } });
    const real = await issues.createIssue(founderId);
    const blocks = [makeBlock("featuredArticle", { articleIds: [sample.id] })];
    const r = await resolveBlocks(blocks, { issueNumber: real.issueNumber, issueDate: "2026-01-01", campaign: "x" });
    expect(r.problems.some((p) => p.level === "blocker" && /development sample/.test(p.message))).toBe(true);

    const devIssue = await db.newsletterIssue.update({ where: { id: real.id }, data: { isDevSeed: true, blocks: blocks as never } });
    const ok = await resolveBlocks(blocks, { issueNumber: devIssue.issueNumber, issueDate: "2026-01-01", campaign: "x", devSample: true });
    expect(ok.problems.filter((p) => /development sample/.test(p.message))).toHaveLength(0);
    await issues.approveIssue(founderId, devIssue.id, { confirmReviewed: true });
    await expect(issues.syncBeehiivDraft(founderId, devIssue.id)).rejects.toThrow(/never sent to Beehiiv/);
    await expect(issues.publishToWebsite(founderId, devIssue.id, { confirmReviewed: true })).rejects.toThrow(/public archive/);
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      await expect(issues.confirmSent(founderId, devIssue.id, { confirmation: "SENT" })).rejects.toThrow(/development sample/);
    } finally {
      (process.env as Record<string, string>).NODE_ENV = prev!;
    }
  });
});
