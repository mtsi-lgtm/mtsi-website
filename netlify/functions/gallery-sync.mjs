// Runs by itself twice a week: Mondays and Thursdays at 08:00 (Iceland is on UTC all year).
import { getStore } from "@netlify/blobs";
import gallery from "../lib/gallery.js";

export default async () => {
  const store = getStore({ name: "mtsi-gallery", consistency: "strong" });
  try {
    console.log("gallery-sync", await gallery.sync(store, "schedule", 14000)); // hard limit is 30 s
  } catch (e) {
    console.error("gallery-sync", e.message);
  }
};

export const config = { schedule: "*/5 * * * *" };
