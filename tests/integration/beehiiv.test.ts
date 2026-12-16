// Beehiiv integration against a local mock of the documented API (no request reaches Beehiiv and
// nothing is ever sent). Verifies: drafts only, update = confirmed replacement without duplicates,
// plan restrictions reported honestly, editor links, website archive independence, subscribers.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { db } from "@/lib/db";
import * as issues from "@/lib/newsletter/issues";
import { PUBLIC_ISSUE_WHERE, featuredArticles } from "@/lib/newsletter/public";
import { handleSignup, refreshSubscriberStatuses } from "@/lib/newsletter/signup";
import { testBeehiiv, checkDraftSupport, getBeehiiv, learnEditorTemplate, editorUrlFor } from "@/lib/integrations/beehiiv";
import { makeBlock } from "@/shared/newsletter";
import { resetDb } from "./helpers";

type Req = { method: string; path: string; body: Record<string, unknown> | null; auth?: string };
const PUB = "pub_11111111-2222-3333-4444-555555555555";
const mock = { requests: [] as Req[], posts: new Map<string, { status: string; body: Record<string, unknown> }>(), subs: new Map<string, string>(), denyPosts: false, n: 0 };
let server: http.Server;
let founderId: string;

function uuid(n: number) { return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`; }

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const path = (req.url ?? "").replace(/^\/v2/, "");
      const body = raw ? JSON.parse(raw) : null;
      mock.requests.push({ method: req.method!, path, body, auth: req.headers.authorization });
      const send = (code: number, data?: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(data === undefined ? "" : JSON.stringify(data)); };
      const base = `/publications/${PUB}`;
      if (req.headers.authorization !== "Bearer test-beehiiv-key") return send(401, { errors: [{ message: "Unauthorized" }] });
      if (req.method === "GET" && path === base) return send(200, { data: { id: PUB, name: "The Daily Unchunk" } });
      if (req.method === "GET" && path.startsWith(`${base}/posts?`)) return send(200, { data: [] });
      if (req.method === "POST" && path === `${base}/posts`) {
        if (mock.denyPosts) return send(403, { errors: [{ message: "This endpoint is only available on the Enterprise plan" }] });
        const id = `post_${uuid(++mock.n)}`;
        mock.posts.set(id, { status: body.status === "draft" ? "draft" : "confirmed", body });
        return send(201, { data: { id } });
      }
      const pm = /^\/publications\/[^/]+\/posts\/([^/?]+)$/.exec(path);
      if (pm) {
        const p = mock.posts.get(decodeURIComponent(pm[1]));
        if (req.method === "GET") return p ? send(200, { data: { id: pm[1], status: p.status, title: p.body.title } }) : send(404, { errors: [{ message: "Not found" }] });
        if (req.method === "DELETE") { if (!p) return send(404, {}); mock.posts.delete(decodeURIComponent(pm[1])); return send(204); }
      }
      if (req.method === "POST" && path === `${base}/subscriptions`) { mock.subs.set(body.email, "active"); return send(201, { data: { id: `sub_${uuid(++mock.n)}`, status: "validating" } }); }
      const sm = /\/subscriptions\/by_email\/(.+)$/.exec(path);
      if (req.method === "GET" && sm) { const st = mock.subs.get(decodeURIComponent(sm[1])); return st ? send(200, { data: { status: st } }) : send(404, {}); }
      send(404, { errors: [{ message: `No mock for ${req.method} ${path}` }] });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { BEEHIIV_API_BASE: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v2`, BEEHIIV_API_KEY: "test-beehiiv-key", BEEHIIV_PUBLICATION_ID: PUB });
  founderId = (await resetDb()).id;
});
afterAll(async () => {
  for (const k of ["BEEHIIV_API_BASE", "BEEHIIV_API_KEY", "BEEHIIV_PUBLICATION_ID"]) delete process.env[k];
  server.close();
  await db.$disconnect();
});
beforeEach(() => { mock.denyPosts = false; });

async function readyIssue() {
  const art = await db.article.create({ data: { title: "Day 12: Pancake Sunday", slug: `day-12-${Date.now()}`, authorId: founderId, status: "PUBLISHED", publishedAt: new Date(Date.now() - 1000), canonicalUrl: "https://elsewhere.example/copy" } });
  const issue = await issues.createIssue(founderId);
  await issues.saveIssue(founderId, issue.id, {
    title: "Pancakes and perseverance", subject: "Day 12: the pancake test", previewText: "How Sunday breakfast went", issueDate: "2026-12-15", coverImageId: null,
    blocks: [makeBlock("header"), makeBlock("featuredArticle", { articleIds: [art.id] }), makeBlock("footer")],
  });
  return { issue, art };
}

describe("Beehiiv connection", () => {
  it("reads credentials from Railway variables and records the publication name", async () => {
    const b = await getBeehiiv();
    expect(b?.source).toBe("env");
    const r = await testBeehiiv();
    expect(r).toEqual({ name: "The Daily Unchunk", canReadPosts: true });
    const row = await db.integrationSetting.findUniqueOrThrow({ where: { provider: "beehiiv" } });
    expect(row.status).toBe("connected");
    expect((row.config as { publicationName: string }).publicationName).toBe("The Daily Unchunk");
    expect(row.secretEnc).toBeNull(); // the key is never written to the database
    expect(mock.requests.every((r) => r.auth === "Bearer test-beehiiv-key")).toBe(true);
  });

  it("checks draft support with a draft it deletes again", async () => {
    const before = mock.requests.length;
    const r = await checkDraftSupport();
    expect(r.status).toBe("draft");
    expect(r.cleanup).toMatch(/deleted/);
    const reqs = mock.requests.slice(before);
    expect(reqs.map((x) => x.method)).toEqual(["POST", "GET", "GET", "DELETE"]);
    expect(mock.posts.size).toBe(0);
  });
});

describe("Save Draft to Beehiiv", () => {
  it("creates an unscheduled draft with the design, subject, preview text and links to OperationUnchunk.com", async () => {
    const { issue, art } = await readyIssue();
    const r = await issues.syncBeehiivDraft(founderId, issue.id);
    const post = mock.posts.get(r.postId)!;
    const body = post.body as Record<string, never>;
    expect(post.status).toBe("draft");
    expect(body.status).toBe("draft");
    expect(body).not.toHaveProperty("scheduled_at");
    expect(body.title).toBe("Pancakes and perseverance");
    expect(body.email_settings).toMatchObject({ email_subject_line: "Day 12: the pancake test", email_preview_text: "How Sunday breakfast went", display_title_in_email: false, custom_live_url: "https://test.operationunchunk.local/newsletter" });
    expect(body.web_settings).toEqual({ hide_from_feed: true });
    const blocks = body.blocks as { type: string; html: string }[];
    expect(blocks).toHaveLength(3); // header, featured story, footer: one editable section each
    expect(blocks.every((b) => b.type === "html")).toBe(true);
    const html = blocks.map((b) => b.html).join("");
    expect(html).toContain(`https://test.operationunchunk.local/articles/${art.slug}?utm_source=`);
    expect(html).not.toContain("elsewhere.example");
    expect(html).not.toMatch(/<html|<head|<style/); // inline-styled sections only

    const saved = await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } });
    expect(saved.beehiivPostId).toBe(r.postId);
    expect(saved.beehiivSyncedAt).toBeInstanceOf(Date);
    expect(saved.status).toBe("DRAFT"); // still editable here
    expect(saved.webPublishedAt).toBeNull(); // Beehiiv and the website are independent
    expect(await db.newsletterIssue.count({ where: { id: issue.id, ...PUBLIC_ISSUE_WHERE } })).toBe(0);
  });

  it("updates by replacing the draft only after confirmation, without leaving duplicates", async () => {
    const issue = await db.newsletterIssue.findFirstOrThrow({ where: { beehiivPostId: { not: null } } });
    const first = issue.beehiivPostId!;
    await expect(issues.syncBeehiivDraft(founderId, issue.id)).rejects.toThrow(/Update Beehiiv Draft/);
    await expect(issues.syncBeehiivDraft(founderId, issue.id, { replace: true })).rejects.toThrow(/Confirm/);
    expect(mock.posts.size).toBe(1);
    const r = await issues.syncBeehiivDraft(founderId, issue.id, { replace: true, confirmOverwrite: true });
    expect(r.replaced).toBe(true);
    expect(r.postId).not.toBe(first);
    expect([...mock.posts.keys()]).toEqual([r.postId]);
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).beehiivPostId).toBe(r.postId);
  });

  it("never replaces a post that is scheduled or sent in Beehiiv", async () => {
    const issue = await db.newsletterIssue.findFirstOrThrow({ where: { beehiivPostId: { not: null } } });
    mock.posts.get(issue.beehiivPostId!)!.status = "confirmed";
    const before = mock.posts.size;
    await expect(issues.syncBeehiivDraft(founderId, issue.id, { replace: true, confirmOverwrite: true })).rejects.toThrow(/scheduled or sent/);
    expect(mock.posts.size).toBe(before);
    expect(mock.posts.get(issue.beehiivPostId!)!.status).toBe("confirmed");
  });

  it("explains a plan restriction instead of pretending it worked", async () => {
    const { issue } = await readyIssue();
    mock.denyPosts = true;
    await expect(issues.syncBeehiivDraft(founderId, issue.id)).rejects.toThrow(/Enterprise/);
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).beehiivPostId).toBeNull();
    const cfg = (await db.integrationSetting.findUniqueOrThrow({ where: { provider: "beehiiv" } })).config as { capabilities: { createDrafts: string } };
    expect(cfg.capabilities.createDrafts).toBe("unsupported");
    const log = await db.newsletterDelivery.findFirstOrThrow({ where: { issueId: issue.id, provider: "beehiiv" } });
    expect(log.status).toBe("error");
  });

  it("only ever asks Beehiiv for drafts", () => {
    const posts = mock.requests.filter((r) => r.method === "POST" && r.path.endsWith("/posts"));
    expect(posts.length).toBeGreaterThan(0);
    for (const p of posts) { expect(p.body?.status).toBe("draft"); expect(p.body).not.toHaveProperty("scheduled_at"); }
    expect(mock.requests.some((r) => r.method === "PUT" || r.method === "PATCH")).toBe(false);
  });
});

describe("Open in Beehiiv", () => {
  it("learns the editor address from a pasted draft link and reuses it for later drafts", async () => {
    const id = `post_${uuid(42)}`;
    expect(learnEditorTemplate("https://evil.example/posts/" + uuid(42), id)).toBeNull();
    expect(learnEditorTemplate("http://app.beehiiv.com/posts/" + uuid(42), id)).toBeNull();
    expect(learnEditorTemplate("https://app.beehiiv.com/posts/" + uuid(41), id)).toBeNull();
    const l = learnEditorTemplate(`https://app.beehiiv.com/posts/${uuid(42)}/edit?x=1`, id)!;
    expect(l.template).toBe("https://app.beehiiv.com/posts/{uuid}/edit");
    expect(editorUrlFor(l.template, `post_${uuid(7)}`)).toBe(`https://app.beehiiv.com/posts/${uuid(7)}/edit`);

    const issue = await db.newsletterIssue.findFirstOrThrow({ where: { beehiivPostId: { not: null } } });
    const u = postUuid(issue.beehiivPostId!);
    await expect(issues.setBeehiivEditorUrl(founderId, issue.id, "https://app.beehiiv.com/posts/")).rejects.toThrow(/Paste the address/);
    await issues.setBeehiivEditorUrl(founderId, issue.id, `https://app.beehiiv.com/posts/${u}/edit`);
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).beehiivEditorUrl).toBe(`https://app.beehiiv.com/posts/${u}/edit`);
    // The next new draft gets its link automatically.
    const { issue: next } = await readyIssue();
    const r = await issues.syncBeehiivDraft(founderId, next.id);
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: next.id } })).beehiivEditorUrl).toBe(`https://app.beehiiv.com/posts/${postUuid(r.postId)}/edit`);
  });
});
function postUuid(id: string) { return id.replace(/^post_/, ""); }

describe("Publish to Website", () => {
  it("adds the issue to the archive independently of Beehiiv, with featured article links", async () => {
    const { issue, art } = await readyIssue();
    await expect(issues.publishToWebsite(founderId, issue.id, { confirmReviewed: false })).rejects.toThrow(/reviewed/);
    await issues.publishToWebsite(founderId, issue.id, { confirmReviewed: true });
    const pub = await db.newsletterIssue.findFirstOrThrow({ where: { id: issue.id, ...PUBLIC_ISSUE_WHERE } });
    expect(pub.status).toBe("APPROVED");
    expect(pub.beehiivPostId).toBeNull();
    expect(pub.html).toContain(art.title);
    expect(featuredArticles(pub.snapshot)).toEqual([{ title: art.title, url: `/articles/${art.slug}` }]);
    await expect(issues.reopenIssue(founderId, issue.id)).rejects.toThrow(/Unpublish/);

    // A Beehiiv draft made afterwards uses the frozen content and links "view online" to the archive.
    const r = await issues.syncBeehiivDraft(founderId, issue.id);
    expect((mock.posts.get(r.postId)!.body.email_settings as Record<string, string>).custom_live_url).toBe(`https://test.operationunchunk.local/newsletter/issues/${pub.issueNumber}`);

    await issues.unpublishFromWebsite(founderId, issue.id);
    expect(await db.newsletterIssue.count({ where: { id: issue.id, ...PUBLIC_ISSUE_WHERE } })).toBe(0);
    await issues.reopenIssue(founderId, issue.id);
    expect((await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).status).toBe("DRAFT");
  });
});

describe("subscribers", () => {
  it("sends website signups to Beehiiv without re-activating unsubscribes, and reads status back", async () => {
    const r = await handleSignup({ email: "Reader@Example.test", source: "homepage", consentText: "I agree" });
    expect(r.synced).toBe(true);
    const sub = mock.requests.find((x) => x.path.endsWith("/subscriptions"))!;
    expect(sub.body).toMatchObject({ email: "reader@example.test", reactivate_existing: false, utm_source: "website-homepage" });
    mock.subs.set("reader@example.test", "inactive"); // they unsubscribed in Beehiiv
    expect(await refreshSubscriberStatuses()).toEqual({ checked: 1, inactive: 1 });
    expect((await db.newsletterSignup.findFirstOrThrow({ where: { email: "reader@example.test" } })).providerStatus).toBe("inactive");
  });
});
