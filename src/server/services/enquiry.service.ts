import { createHash } from "node:crypto";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { ENQUIRY_STATUSES, Enquiry } from "@/src/server/models";
import { Image } from "@/src/server/models/Image";
import { recordEvent } from "./stats.service";
import { claim, isDate, release } from "./availability.service";
import { announceEnquiry } from "./enquiry-events";

type Body = Record<string, unknown>;

/** Stores a validated form submission so it can be managed in the admin panel. */
export async function saveEnquiry(kind: "booking" | "contact", body: Body) {
  try {
    await connectDB();
    const data = {
      kind,
      name: String((kind === "booking" ? body.firstName : body.name) ?? ""),
      phone: String((kind === "booking" ? body.phoneNumber : body.phone) ?? ""),
      service: String((kind === "booking" ? body.serviceName : body.subject) ?? ""),
      eventDate: kind === "booking" ? String(body.date) : "",
      slot: String(body.slot ?? "").slice(0, 40),
      message: String(body.message ?? ""),
      looks: Array.isArray(body.looks) ? body.looks.map(String).filter((id) => isValidObjectId(id)).slice(0, 50) : [],
    };
    // A double submit within ten minutes is one enquiry.
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([data, Math.floor(Date.now() / 600_000)]))
      .digest("hex");
    const result = await Enquiry.updateOne({ fingerprint }, { $setOnInsert: { ...data, fingerprint } }, { upsert: true });
    if (result.upsertedCount) {
      if (kind === "booking") await recordEvent("appointment");
      announceEnquiry(kind);
    }
  } catch (error) {
    // The email is still sent, so the business does not lose the request.
    console.error("Could not store enquiry:", error);
  }
}

export const KEEP_MONTHS = 3;

/** Enquiries are kept for three months. One for an appointment more recent than that stays. */
export async function deleteOldEnquiries(now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - KEEP_MONTHS);
  // Contact messages have no appointment date; an empty one counts as old.
  const { deletedCount } = await Enquiry.deleteMany({
    createdAt: { $lt: cutoff },
    $or: [{ eventDate: { $in: [null, ""] } }, { eventDate: { $lt: cutoff.toISOString().slice(0, 10) } }],
  });
  return deletedCount;
}

export async function listEnquiries(query: URLSearchParams) {
  await connectDB();
  // Cleared whenever the list is opened; a failure must not hide the list.
  await deleteOldEnquiries().catch((error) => console.error("Could not delete old enquiries:", error));
  const status = query.get("status");
  const filter = ENQUIRY_STATUSES.some((s) => s === status) ? { status: status as "new" } : {};
  const page = Math.max(1, parseInt(query.get("page") ?? "", 10) || 1);
  const total = await Enquiry.countDocuments(filter);
  const items = await Enquiry.find(filter)
    .select("-fingerprint")
    .sort({ createdAt: -1 })
    .skip((page - 1) * 30)
    .limit(30)
    .populate({ path: "looks", model: Image, select: "image_url" });
  return { items, total, pages: Math.ceil(total / 30) };
}

export async function updateEnquiry(id: string, body: Body) {
  if (!isValidObjectId(id)) throw new ApiError(400, "Invalid enquiry id");
  await connectDB();
  const update: Body = {};
  if ("status" in body) {
    if (!ENQUIRY_STATUSES.some((s) => s === body.status)) throw new ApiError(400, "Invalid status");
    update.status = body.status;
  }
  if ("notes" in body) update.notes = String(body.notes).slice(0, 2000);
  if ("slot" in body) update.slot = String(body.slot).slice(0, 40);
  if ("eventDate" in body) {
    const date = String(body.eventDate);
    if (date && !isDate(date)) throw new ApiError(400, "Invalid date");
    update.eventDate = date;
  }
  const enquiry = await Enquiry.findById(id);
  if (!enquiry) throw new ApiError(404, "Enquiry not found");
  const next = { status: enquiry.status, eventDate: enquiry.eventDate ?? "", slot: enquiry.slot ?? "", ...update };
  const holds = (status: unknown) => status === "confirmed" || status === "completed";
  const moved = next.eventDate !== (enquiry.eventDate ?? "") || next.slot !== (enquiry.slot ?? "");

  if (holds(next.status) && (moved || !holds(enquiry.status))) {
    if (moved) await release(id);
    try {
      await claim(id, String(next.eventDate), String(next.slot));
    } catch (error) {
      // Put the previous reservation back if a move was refused.
      if (moved && holds(enquiry.status)) await claim(id, enquiry.eventDate ?? "", enquiry.slot ?? "").catch(() => {});
      throw error;
    }
  } else if (!holds(next.status)) {
    await release(id);
  }
  await Enquiry.updateOne({ _id: id }, update);
  announceEnquiry("update");
}

/** Removes one enquiry and frees the appointment slot it was holding. */
export async function deleteEnquiry(id: string) {
  if (!isValidObjectId(id)) throw new ApiError(400, "Invalid enquiry id");
  await connectDB();
  const enquiry = await Enquiry.findById(id);
  if (!enquiry) throw new ApiError(404, "Enquiry not found");
  await release(id);
  await Enquiry.deleteOne({ _id: id });
  announceEnquiry("delete");
}
