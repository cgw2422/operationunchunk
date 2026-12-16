// Local stand-in for the Beehiiv API (and TikTok's oEmbed check) used by E2E tests (never contacts Beehiiv, never sends).
// Implements only the documented endpoints the app uses. GET /_requests lists what it received.
import http from "node:http";

const port = Number(process.env.MOCK_BEEHIIV_PORT || 3199);
const posts = new Map<string, { status: string; body: Record<string, unknown> }>();
const requests: { method: string; path: string; body: unknown }[] = [];
let n = 0;
const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const path = (req.url ?? "").replace(/^\/v2/, "");
    const send = (code: number, data?: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(data === undefined ? "" : JSON.stringify(data)); };
    if (path === "/_health") return send(200, { ok: true });
    if (path === "/_requests") return send(200, { requests, posts: Object.fromEntries(posts) });
    // TikTok's public oEmbed endpoint (TIKTOK_AUTH_BASE points here in E2E). IDs ending 404 don't exist.
    if (path.startsWith("/oembed?")) {
      const u = new URL(path, "http://x").searchParams.get("url") ?? "";
      return /404(\D|$)/.test(u) ? send(400, { code: 400, message: "Something went wrong" }) : send(200, { version: "1.0", type: "video", provider_name: "TikTok", embed_product_id: (/(\d{8,25})/.exec(u) ?? [])[1] ?? "" });
    }
    const body = raw ? JSON.parse(raw) : null;
    requests.push({ method: req.method!, path, body });
    if (req.headers.authorization !== "Bearer e2e-beehiiv-key") return send(401, { errors: [{ message: "Unauthorized" }] });
    if (req.method === "GET" && /^\/publications\/[^/]+$/.test(path.split("?")[0])) return send(200, { data: { name: "The Daily Unchunk (mock)" } });
    if (req.method === "GET" && /\/posts\?/.test(path)) return send(200, { data: [] });
    if (req.method === "POST" && /\/posts$/.test(path)) { const id = `post_${uuid(++n)}`; posts.set(id, { status: body.status === "draft" ? "draft" : "confirmed", body }); return send(201, { data: { id } }); }
    const pm = /\/posts\/([^/?]+)$/.exec(path);
    if (pm) {
      const p = posts.get(pm[1]);
      if (req.method === "GET") return p ? send(200, { data: { id: pm[1], status: p.status } }) : send(404, {});
      if (req.method === "DELETE") { posts.delete(pm[1]); return send(204); }
    }
    if (req.method === "POST" && /\/subscriptions$/.test(path)) return send(201, { data: { id: `sub_${uuid(++n)}`, status: "active" } });
    if (/\/subscriptions\/by_email\//.test(path)) return send(200, { data: { status: "active" } });
    send(404, { errors: [{ message: "not mocked" }] });
  });
}).listen(port, "127.0.0.1");
