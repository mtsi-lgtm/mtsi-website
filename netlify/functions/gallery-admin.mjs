// Admin side of the photo gallery. Needs the session cookie from admin-auth.
// POST { action: "status" | "connect" (token) | "sync" | "disconnect" | "hide" (id, hidden) }
import { getStore } from "@netlify/blobs";
import gallery from "../lib/gallery.js";
import session from "../lib/session.js";

const json = (status, body) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const strong = (name) => getStore({ name, consistency: "strong" });
  if (!(await session.hasSession({ headers: { cookie: req.headers.get("cookie") || "" } }, strong("mtsi-admin")))) {
    return json(401, { error: "Unauthorized" });
  }
  const body = await req.json().catch(() => ({}));
  const store = strong("mtsi-gallery");

  try {
    switch (body.action) {
      case "status": {
        const [ig, index, hidden, check] = await Promise.all(["ig", "index", "hidden", "check"].map((k) => store.get(k, { type: "json" })));
        return json(200, {
          ok: true, account: gallery.ACCOUNT, connected: !!ig, expiresAt: ig ? ig.expiresAt : null,
          items: (index && index.items) || [], hidden: hidden || [], check: check || null,
        });
      }
      case "connect": {
        const token = String(body.token || "").trim();
        if (!token) return json(400, { error: "Lykil vantar" });
        return json(200, { ok: true, username: await gallery.connect(store, token) });
      }
      case "sync":
        return json(200, { ok: true, ...(await gallery.sync(store, "admin", 18000)) });
      case "disconnect":
        await store.delete("ig");
        return json(200, { ok: true });
      case "hide": {
        const set = new Set((await store.get("hidden", { type: "json" })) || []);
        if (body.hidden) set.add(String(body.id)); else set.delete(String(body.id));
        await store.setJSON("hidden", [...set]);
        return json(200, { ok: true });
      }
      default:
        return json(400, { error: "Invalid action" });
    }
  } catch (e) {
    console.error("gallery-admin", body.action, e.message);
    return json(502, { error: e.message });
  }
};
