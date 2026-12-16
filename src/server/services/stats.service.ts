import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Category, Collection, Enquiry, ENQUIRY_STATUSES, Stat } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { BlogPost } from "@/src/server/models/blog";
import { activeCollections } from "./counts";

/** What a visitor can share, and how. Counted apart from enquiries sent to the business. */
export const SHARE_KINDS = ["photo", "category", "collection", "lookbook", "album", "recommendation", "blog"] as const;
export const SHARE_ACTIONS = ["share", "copy", "whatsapp"] as const;
const SHARE_EVENTS = SHARE_ACTIONS.flatMap((action) => SHARE_KINDS.map((kind) => `share_${action}_${kind}`));

/** Events a visitor's browser may report. */
export const PUBLIC_EVENTS = [
  ...SHARE_EVENTS,
  "gallery_view",
  "category_view",
  "image_view",
  "favorite",
  "shortlist",
  "category_share",
  "collection_share",
  "collection_view",
  "whatsapp_click",
  "assistant_session",
  "assistant_complete",
  "assistant_view",
  "assistant_share",
  "assistant_whatsapp",
  "assistant_no_match",
  "assistant_tap",
  "assistant_look",
  "assistant_date",
  "assistant_recommend",
  "album_view",
  "blog_view",
  "blog_whatsapp_share",
  "blog_copy_link",
  "blog_enquiry_click",
  "blog_appointment_click",
  "blog_service_click",
  "blog_gbp_visit",
];

/** Calendar day in India, where the business operates. */
const day = (date = new Date()) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export async function recordEvent(type: string, ref = "") {
  await connectDB();
  await Stat.updateOne({ type, ref, day: day() }, { $inc: { count: 1 } }, { upsert: true });
}

export async function recordPublicEvent(type: unknown, ref: unknown) {
  const name = String(type);
  const id = String(ref ?? "");
  // A tapped suggestion is counted by its wording: short, with no long run of digits.
  const wording = (name === "assistant_tap" || name === "assistant_look") && /^(?!.*\d{5})[\p{L}\p{M}\p{N} &+'’.,()\/-]{1,60}$/u.test(id);
  if (!PUBLIC_EVENTS.includes(name) || (id && !wording && !isValidObjectId(id) && !/^[\w-]{10,40}$/.test(id))) {
    throw new ApiError(400, "Unknown event");
  }
  await recordEvent(name, id);
  if (name === "collection_view" && id) await Collection.updateOne({ token: id }, { $inc: { views: 1 } });
}

async function top(types: string[], from: string, to: string) {
  const rows = await Stat.aggregate<{ _id: string; count: number }>([
    { $match: { type: { $in: types }, day: { $gte: from, $lte: to }, ref: { $ne: "" } } },
    { $group: { _id: "$ref", count: { $sum: "$count" } } },
    { $sort: { count: -1 } },
    { $limit: 8 },
  ]);
  return rows.filter((r) => isValidObjectId(r._id));
}

async function named(rows: { _id: string; count: number }[]) {
  const found = await Category.find({ _id: { $in: rows.map((r) => r._id) } }).select("name").lean();
  const names = new Map(found.map((c) => [String(c._id), c.name]));
  return rows.flatMap((r) => (names.has(r._id) ? [{ name: names.get(r._id), count: r.count }] : []));
}

async function pictured(rows: { _id: string; count: number }[]) {
  const found = await Image.find({ _id: { $in: rows.map((r) => r._id) } }).select("image_url title").lean();
  const images = new Map(found.map((i) => [String(i._id), i]));
  return rows.flatMap((r) => {
    const image = images.get(r._id);
    return image ? [{ id: r._id, url: image.image_url, name: image.title, count: r.count }] : [];
  });
}

/** Most counted free-text refs (option names, keywords) of one event type. */
async function topWords(type: string, from: string, to: string, limit = 10) {
  const rows = await Stat.aggregate<{ _id: string; count: number }>([
    { $match: { type, day: { $gte: from, $lte: to }, ref: { $ne: "" } } },
    { $group: { _id: "$ref", count: { $sum: "$count" } } },
    { $sort: { count: -1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({ name: r._id, count: r.count }));
}

/** Most viewed articles. Counts come only from recorded visits; titles from the saved articles. */
async function blogTop(from: string, to: string) {
  const rows = await top(["blog_view"], from, to);
  const found = await BlogPost.find({ _id: { $in: rows.map((r) => r._id) } }).select("title live.title").lean();
  const titles = new Map(found.map((p) => [String(p._id), (p.live?.title as string) || p.title]));
  return rows.flatMap((r) => (titles.has(r._id) ? [{ name: titles.get(r._id) as string, count: r.count }] : []));
}

export async function analytics(from?: string | null, to?: string | null) {
  await connectDB();
  const valid = (value?: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
  const start = valid(from) ?? day(new Date(Date.now() - 29 * 86_400_000));
  const end = valid(to) ?? day();
  const totals = await Stat.aggregate<{ _id: string; count: number }>([
    { $match: { day: { $gte: start, $lte: end } } },
    { $group: { _id: "$type", count: { $sum: "$count" } } },
  ]);
  return {
    from: start,
    to: end,
    totals: Object.fromEntries(totals.map((t) => [t._id, t.count])),
    enquiries: await Enquiry.countDocuments({
      createdAt: { $gte: new Date(`${start}T00:00:00+05:30`), $lte: new Date(`${end}T23:59:59+05:30`) },
    }),
    viewedCategories: await named(await top(["category_view"], start, end)),
    sharedCategories: await named(await top(["category_share"], start, end)),
    viewedImages: await pictured(await top(["image_view"], start, end)),
    shortlistedImages: await pictured(await top(["favorite", "shortlist"], start, end)),
    likedImages: await pictured(await top(["favorite"], start, end)),
    blogArticles: await blogTop(start, end),
    assistantServices: await topWords("assistant_service", start, end),
    assistantOccasions: await topWords("assistant_occasion", start, end),
    assistantLooks: await topWords("assistant_look", start, end),
    assistantTaps: await topWords("assistant_tap", start, end),
    assistantAsked: await topWords("assistant_asked", start, end),
    assistantUnlisted: await topWords("assistant_unlisted", start, end),
  };
}

// Only a safety net against a mistyped year.
const MAX_DAYS = 1100;
const DAY_MS = 86_400_000;

/** Gallery views per day, for the last week unless dates are given. Days with no visits are zero, so there are no gaps. */
export async function dailyViews(from?: string | null, to?: string | null) {
  await connectDB();
  const time = (value?: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN);
  const end = time(to) || Date.parse(day());
  const asked = time(from) || end - 6 * DAY_MS;
  const start = Math.min(end, Math.max(asked, end - (MAX_DAYS - 1) * DAY_MS));
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const rows = await Stat.aggregate<{ _id: string; count: number }>([
    { $match: { type: "gallery_view", day: { $gte: iso(start), $lte: iso(end) } } },
    { $group: { _id: "$day", count: { $sum: "$count" } } },
  ]);
  const perDay = new Map(rows.map((r) => [r._id, r.count]));
  return Array.from({ length: (end - start) / DAY_MS + 1 }, (_, i) => {
    const date = iso(start + i * DAY_MS);
    return { date, count: perDay.get(date) ?? 0 };
  });
}

export async function dashboard() {
  await connectDB();
  const live = { deletedAt: null };
  const [images, published, categories, collections, enquiries, upcoming, recent, views, statuses] = await Promise.all([
    Image.countDocuments(live),
    Image.countDocuments({ ...live, published: { $ne: false } }),
    Category.countDocuments(),
    activeCollections(),
    Enquiry.countDocuments(),
    Enquiry.find({ eventDate: { $gte: day() }, status: { $in: ["new", "contacted", "confirmed"] } })
      .sort({ eventDate: 1 })
      .limit(5)
      .select("name service eventDate status")
      .lean(),
    Image.find(live).sort({ createdAt: -1 }).limit(8).select("image_url title").lean(),
    Stat.aggregate<{ count: number }>([
      { $match: { type: "gallery_view" } },
      { $group: { _id: null, count: { $sum: "$count" } } },
    ]),
    Enquiry.aggregate<{ _id: string; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return {
    images,
    published,
    categories,
    collections,
    enquiries,
    views: views[0]?.count ?? 0,
    statuses: ENQUIRY_STATUSES.map((name) => ({ name, count: statuses.find((s) => s._id === name)?.count ?? 0 })),
    upcoming: upcoming.map((u) => ({ ...u, _id: String(u._id) })),
    recent: recent.map((r) => ({ id: String(r._id), url: r.image_url })),
    topCategories: await named(await top(["category_view"], "0000-00-00", "9999-99-99")),
  };
}
