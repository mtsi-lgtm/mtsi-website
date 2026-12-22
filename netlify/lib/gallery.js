// Photo gallery fed from the federation's Instagram account.
//
// Everything lives in the Netlify Blobs store "mtsi-gallery":
//   "ig"         { token, username, tokenAt, expiresAt }   access token, never sent to a browser
//   "index"      { items: [{ id, caption, date, permalink }], lastSync }
//   "hidden"     [ids]                                     photos hidden by an admin
//   "check"      { at, by, error }                         outcome of the latest run
//   "img/<id>"   the photo itself (Instagram's own image links expire)
//
// Uses the official "Instagram API with Instagram login". Tokens last 60 days
// and are renewed on every sync, so the connection stays alive by itself.

const API = "https://graph.instagram.com";
const ACCOUNT = "muaythaisambandislands";
const DAY = 24 * 60 * 60 * 1000;

async function api(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = data.error || {};
    const err = new Error(e.code === 190
      ? "Instagram hafnaði lyklinum. Hann er rangur eða útrunninn, búðu til nýjan og tengdu aftur."
      : "Villa frá Instagram: " + (e.message || res.status));
    throw err;
  }
  return data;
}

async function connect(store, token) {
  const me = await api(`${API}/me?fields=username&access_token=${encodeURIComponent(token)}`);
  if (me.username !== ACCOUNT) throw new Error(`Lykillinn er fyrir @${me.username}, en vefurinn sækir myndir frá @${ACCOUNT}.`);
  await store.setJSON("ig", { token, username: me.username, tokenAt: Date.now(), expiresAt: Date.now() + 60 * DAY });
  return me.username;
}

async function renewToken(store, ig) {
  if (Date.now() - ig.tokenAt < 2 * DAY) return ig; // Instagram requires at least 24 hours
  const r = await api(`${API}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(ig.token)}`);
  const next = { ...ig, token: r.access_token, tokenAt: Date.now(), expiresAt: Date.now() + r.expires_in * 1000 };
  await store.setJSON("ig", next);
  return next;
}

// Every photo on the account, newest first. Albums are unfolded, videos skipped.
async function listPhotos(token) {
  const photos = [];
  let url = `${API}/me/media?limit=50&fields=id,caption,media_type,media_url,permalink,timestamp,children%7Bid,media_type,media_url%7D&access_token=${encodeURIComponent(token)}`;
  while (url) {
    const page = await api(url);
    for (const post of page.data || []) {
      const media = post.media_type === "CAROUSEL_ALBUM" ? ((post.children && post.children.data) || []) : [post];
      for (const m of media) {
        if (m.media_type !== "IMAGE" || !m.media_url) continue;
        photos.push({ id: String(m.id), url: m.media_url, caption: post.caption || "", date: post.timestamp || "", permalink: post.permalink || "" });
      }
    }
    const next = page.paging && page.paging.next;
    url = next && next.startsWith(API + "/") ? next : null;
  }
  return photos;
}

// Brings the gallery in line with Instagram. Stops when the time budget is
// used up and reports how many photos remain; the next run carries on.
async function sync(store, by, budgetMs) {
  const deadline = Date.now() + budgetMs;
  try {
    let ig = await store.get("ig", { type: "json" });
    if (!ig) {
      await store.setJSON("check", { at: Date.now(), by, error: "" });
      return { connected: false, added: 0, remaining: 0, total: 0 };
    }
    ig = await renewToken(store, ig);
    const photos = await listPhotos(ig.token);
    const index = (await store.get("index", { type: "json" })) || { items: [] };
    const have = new Set(index.items.map((x) => x.id));
    const queue = photos.filter((p) => !have.has(p.id));
    let added = 0, failed = 0;

    const worker = async () => {
      while (queue.length && Date.now() < deadline) {
        const p = queue.shift();
        try {
          const res = await fetch(p.url, { signal: AbortSignal.timeout(10000) });
          const type = res.headers.get("content-type") || "";
          if (!res.ok || !type.startsWith("image/")) throw new Error("bad image");
          await store.set("img/" + p.id, await res.arrayBuffer(), { metadata: { type } });
          have.add(p.id);
          added++;
        } catch (e) { failed++; }
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));

    // Posts deleted on Instagram disappear here too
    const live = new Set(photos.map((p) => p.id));
    for (const old of index.items) if (!live.has(old.id)) await store.delete("img/" + old.id);

    const items = photos.filter((p) => have.has(p.id)).map(({ url, ...rest }) => rest);
    await store.setJSON("index", { items, lastSync: Date.now() });
    await store.setJSON("check", { at: Date.now(), by, error: failed ? `${failed} myndir náðust ekki, reynt verður aftur næst.` : "" });
    return { connected: true, added, failed, remaining: queue.length, total: items.length };
  } catch (e) {
    await store.setJSON("check", { at: Date.now(), by, error: e.message });
    throw e;
  }
}

module.exports = { ACCOUNT, connect, sync };
