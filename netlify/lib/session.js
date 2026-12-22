// Shared admin authentication for the Netlify functions.
//
// The password hash and the session signing secret live in Netlify Blobs
// (store "mtsi-admin", key "auth") and never in this public repo.
// Forgotten password: delete that blob in Netlify and run the "setup" action
// of admin-auth again (requires the ADMIN_TOKEN environment variable).

const crypto = require("crypto");
const { getStore, connectLambda } = require("@netlify/blobs");

const COOKIE = "mtsi_session";
const COOKIE_ATTRS = "Path=/.netlify/functions; HttpOnly; Secure; SameSite=Strict";
const SESSION_MS = 12 * 60 * 60 * 1000;

function openStore(event, name) {
  try {
    connectLambda(event);
    return getStore(name);
  } catch (e) {
    // Fallback: explicit credentials (e.g. local dev without Netlify context)
    const siteID = process.env.SITE_ID || process.env.NETLIFY_SITE_ID || process.env.MTSI_SITE_ID;
    const token = process.env.NETLIFY_API_TOKEN;
    if (siteID && token) return getStore({ name, siteID, token });
    throw e;
  }
}

const adminStore = (event) => openStore(event, "mtsi-admin");
const loadAuth = (store) => store.get("auth", { type: "json" });
const saveAuth = (store, auth) => store.set("auth", JSON.stringify(auth));

function safeEqual(a, b) {
  const h = (v) => crypto.createHash("sha256").update(String(v)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

function hashPassword(pass, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(String(pass), salt, 64).toString("hex") };
}

function checkPassword(auth, pass) {
  return safeEqual(hashPassword(pass, auth.salt).hash, auth.hash);
}

const sign = (secret, payload) => crypto.createHmac("sha256", secret).update(payload).digest("base64url");

function sessionCookie(auth) {
  const payload = String(Date.now());
  return `${COOKIE}=${payload}.${sign(auth.secret, payload)}; ${COOKIE_ATTRS}`;
}

const clearCookie = () => `${COOKIE}=; ${COOKIE_ATTRS}; Max-Age=0`;

// True when the request carries a valid, unexpired session that was issued
// after the last password change. Newer-style functions pass their own store.
async function hasSession(event, store) {
  const raw = (event.headers && (event.headers.cookie || event.headers.Cookie)) || "";
  const part = raw.split(";").map((s) => s.trim()).find((s) => s.startsWith(COOKIE + "="));
  if (!part) return false;
  const [payload, sig] = part.slice(COOKIE.length + 1).split(".");
  const issued = Number(payload);
  if (!sig || !Number.isFinite(issued)) return false;
  const auth = await loadAuth(store || adminStore(event));
  if (!auth || !safeEqual(sig, sign(auth.secret, payload))) return false;
  return issued >= (auth.validFrom || 0) && Date.now() - issued < SESSION_MS;
}

module.exports = { openStore, adminStore, loadAuth, saveAuth, safeEqual, hashPassword, checkPassword, sessionCookie, clearCookie, hasSession };
