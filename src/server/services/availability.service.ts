import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { DayLoad, Enquiry, ENQUIRY_STATUSES } from "@/src/server/models";
import { businessToday } from "@/src/lib/shared";
import type { SiteSettings } from "@/src/content/defaults";
import { readSettings } from "./settings.service";

export type DayStatus = "available" | "full" | "blocked" | "past";
export type Day = { date: string; status: DayStatus; slots: string[] };
type Rules = SiteSettings["availability"];

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

/** A blocked range wins over everything; an explicitly opened date overrides the weekly off day. */
export function isOpen(rules: Rules, date: string) {
  if (rules.blocked.some((r) => date >= r.from && date <= (r.to || r.from))) return false;
  if (rules.openDates.includes(date)) return true;
  return rules.workingDays[DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]];
}

/** Status of each date. Contains no customer information. */
async function days(dates: string[]): Promise<Day[]> {
  const { availability: rules } = await readSettings();
  const today = businessToday();
  const statuses: (typeof ENQUIRY_STATUSES)[number][] = rules.pendingBlocks ? ["new", "contacted", "confirmed", "completed"] : ["confirmed", "completed"];
  const booked = await Enquiry.find({ eventDate: { $in: dates }, status: { $in: statuses } })
    .select("eventDate slot")
    .lean();
  const slots = rules.slots.filter(Boolean);
  return dates.map((date) => {
    const taken = booked.filter((b) => b.eventDate === date);
    const free = slots.filter((slot) => taken.filter((b) => b.slot === slot).length < rules.capacity);
    const full = slots.length
      ? !free.length || taken.length >= rules.capacity * slots.length
      : taken.length >= rules.capacity;
    const status: DayStatus = date < today ? "past" : !isOpen(rules, date) ? "blocked" : full ? "full" : "available";
    return { date, status, slots: status === "available" ? free : [] };
  });
}

export async function monthAvailability(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ApiError(400, "Invalid month");
  await connectDB();
  const enabled = (await readSettings()).availability.enabled;
  if (!enabled) return { enabled, today: businessToday(), days: [] };
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const dates = Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  return { enabled, today: businessToday(), days: await days(dates) };
}

/** null when the owner has not switched the calendar on: nothing can be promised. */
export async function checkDate(date: string): Promise<Day | null> {
  if (!isDate(date)) return null;
  await connectDB();
  if (!(await readSettings()).availability.enabled) return null;
  return (await days([date]))[0];
}

/**
 * Reserves a place for a confirmed booking. The filter and the unique key make this a
 * single atomic step, so two simultaneous confirmations cannot exceed capacity.
 */
export async function claim(enquiryId: string, date: string, slot: string) {
  const { availability: rules } = await readSettings();
  if (!rules.enabled || !date) return;
  const slots = rules.slots.filter(Boolean);
  if (!isOpen(rules, date)) throw new ApiError(409, "That date is blocked or not a working day");
  if (slots.length && !slots.includes(slot)) throw new ApiError(400, "Choose a time slot before confirming");
  const key = `${date}|${slots.length ? slot : ""}`;
  // Bookings confirmed before the calendar was switched on still count.
  const earlier = await Enquiry.find({
    eventDate: date,
    ...(slots.length && { slot }),
    status: { $in: ["confirmed", "completed"] },
    _id: { $ne: enquiryId },
  }).select("_id");
  await DayLoad.init();
  await DayLoad.updateOne({ key }, { $addToSet: { ids: { $each: earlier.map((e) => String(e._id)) } } }, { upsert: true });
  const result = await DayLoad.updateOne(
    { key, $or: [{ ids: enquiryId }, { [`ids.${rules.capacity - 1}`]: { $exists: false } }] },
    { $addToSet: { ids: enquiryId } },
  );
  if (!result.matchedCount) throw new ApiError(409, "That date is already fully booked");
}

export const release = (enquiryId: string) => DayLoad.updateMany({ ids: enquiryId }, { $pull: { ids: enquiryId } });
