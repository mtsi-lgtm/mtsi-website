// Public: the photo list, or one photo with ?id=
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore("mtsi-gallery");
  const id = new URL(req.url).searchParams.get("id");

  if (id !== null) {
    if (!/^\d{1,30}$/.test(id)) return new Response("Bad id", { status: 400 });
    const img = await store.getWithMetadata("img/" + id, { type: "arrayBuffer" });
    if (!img) return new Response("Not found", { status: 404 });
    return new Response(img.data, {
      headers: {
        "Content-Type": img.metadata.type || "image/jpeg",
        "Cache-Control": "public, max-age=604800",
        "Netlify-CDN-Cache-Control": "public, durable, max-age=604800",
      },
    });
  }

  const [index, hidden, check] = await Promise.all(["index", "hidden", "check"].map((k) => store.get(k, { type: "json" })));
  const hide = new Set(hidden || []);
  return Response.json(
    { items: ((index && index.items) || []).filter((x) => !hide.has(x.id)), checkedAt: (check && check.at) || null },
    { headers: { "Cache-Control": "public, max-age=60" } }
  );
};
