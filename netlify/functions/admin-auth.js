// /.netlify/functions/admin-auth
// Admin login. POST body:
//   { action: "status" }                          -> is there a valid session?
//   { action: "login", user, pass }               -> sets an HttpOnly session cookie
//   { action: "logout" }                          -> clears it
//   { action: "change-password", current, pass }  -> needs a session; signs out other sessions
//   { action: "setup", token, user, pass }        -> first-time setup only (ADMIN_TOKEN);
//                                                    refused once credentials exist

const crypto = require("crypto");
const S = require("../lib/session");

const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const MIN_LENGTH = 8;

function reply(statusCode, body, cookie) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return { statusCode, headers, body: JSON.stringify(body) };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch (e) { return reply(400, { error: "Invalid JSON" }); }

  try {
    const { action } = body;
    if (action === "logout") return reply(200, { ok: true }, S.clearCookie());
    if (action === "status") return reply(200, { ok: await S.hasSession(event) });

    const store = S.adminStore(event);
    const auth = await S.loadAuth(store);

    if (action === "setup") {
      const expected = process.env.ADMIN_TOKEN;
      if (!expected || !body.token || !S.safeEqual(body.token, expected)) return reply(401, { error: "Unauthorized" });
      if (auth) return reply(409, { error: "Already configured" });
      if (!body.user || String(body.pass || "").length < MIN_LENGTH) return reply(400, { error: "Missing user/pass" });
      await S.saveAuth(store, {
        user: String(body.user), ...S.hashPassword(body.pass),
        secret: crypto.randomBytes(32).toString("hex"), validFrom: 0,
      });
      return reply(200, { ok: true });
    }

    if (!auth) return reply(503, { error: "Innskráning hefur ekki verið sett upp" });

    if (action === "login" || action === "change-password") {
      if (action === "change-password" && !(await S.hasSession(event))) return reply(401, { error: "Innskráning útrunnin" });

      // Slow down password guessing: 10 failures per IP in 15 minutes
      const ip = event.headers["x-nf-client-connection-ip"] || "unknown";
      const failKey = "fail-" + crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
      const prev = await store.get(failKey, { type: "json" });
      const fails = prev && Date.now() - prev.since < FAIL_WINDOW_MS ? prev : { count: 0, since: Date.now() };
      if (fails.count >= MAX_FAILS) return reply(429, { error: "Of margar tilraunir. Reyndu aftur eftir 15 mínútur." });

      const given = action === "login" ? body.pass : body.current;
      const passOk = S.checkPassword(auth, given || "");
      const userOk = action !== "login" || S.safeEqual(body.user || "", auth.user);
      if (!passOk || !userOk) {
        await store.set(failKey, JSON.stringify({ count: fails.count + 1, since: fails.since }));
        return action === "login"
          ? reply(401, { error: "Rangt notandanafn eða lykilorð" })
          : reply(403, { error: "Núverandi lykilorð er rangt" });
      }
      if (prev) await store.delete(failKey);

      if (action === "login") return reply(200, { ok: true }, S.sessionCookie(auth));

      if (String(body.pass || "").length < MIN_LENGTH) return reply(400, { error: `Lykilorð verður að vera a.m.k. ${MIN_LENGTH} stafir` });
      const next = { ...auth, ...S.hashPassword(body.pass), validFrom: Date.now() };
      await S.saveAuth(store, next);
      return reply(200, { ok: true }, S.sessionCookie(next));
    }

    return reply(400, { error: "Invalid action" });
  } catch (e) {
    console.error("admin-auth", e);
    return reply(500, { error: "Villa á netþjóni" });
  }
};
