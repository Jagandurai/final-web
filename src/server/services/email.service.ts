import { createHash } from "node:crypto";
import { Resend } from "resend";
import { appEnv, requireEnv } from "@/src/server/env";
import { ApiError } from "@/src/server/http/errors";
import { refCode } from "@/src/lib/shared";
import { saveEnquiry } from "./enquiry.service";
import { checkDate } from "./availability.service";
import { getSettings } from "./settings.service";

const MAX_FIELD = 5000;

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Returns the string fields; 400 when a required field is missing or oversized. */
function fields<K extends string>(body: Record<string, unknown>, required: K[], optional: K[] = []) {
  const out = {} as Record<K, string>;
  for (const key of [...required, ...optional]) {
    const raw = body[key] ? String(body[key]) : "";
    if (!raw && required.includes(key)) throw new ApiError(400, "Missing required fields");
    if (raw.length > MAX_FIELD) throw new ApiError(400, "Field too long");
    out[key] = raw;
  }
  return out;
}

/** Only production mails the business. Elsewhere: the test recipient, or nothing at all. */
const recipient = (inbox: string) => (appEnv() === "production" ? inbox : process.env.EMAIL_TEST_RECIPIENT);

const lookList = (looks: unknown) =>
  Array.isArray(looks) ? looks.slice(0, 50).map((id) => refCode(String(id))).join(", ") : "";

export async function send(subject: string, title: string, rows: [string, string][], key?: string) {
  const inbox = (await getSettings()).business.email;
  const to = recipient(inbox);
  if (!to) {
    console.warn(`Email suppressed (APP_ENV=${appEnv()}, no EMAIL_TEST_RECIPIENT)`);
    return { id: "suppressed" };
  }
  // An identical submission in the same 10-minute window is delivered once by Resend.
  const idempotencyKey = key ?? createHash("sha256")
    .update(JSON.stringify([to, subject, rows, Math.floor(Date.now() / 600_000)]))
    .digest("hex");
  const resend = new Resend(requireEnv("RESEND_API_KEY"));
  const { data, error } = await resend.emails.send({
    from: "Lovely Looks <onboarding@resend.dev>",
    to: [to],
    subject: subject.replace(/[\r\n]+/g, " "),
    replyTo: inbox,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #222;">
        <h2 style="color: #7b1fa2; margin-bottom: 16px;">${title}</h2>
        ${rows.map(([label, value]) => `<p><strong>${label}:</strong> ${escapeHtml(value)}</p>`).join("\n        ")}
      </div>
    `,
  }, { idempotencyKey });
  if (error) throw new ApiError(500, error.message);
  return data;
}

/** `website` is a hidden form field: people leave it empty, form-filling bots do not. */
const isBot = (body: Record<string, unknown>) => Boolean(body.website);

function check(valid: boolean, message: string) {
  if (!valid) throw new ApiError(400, message);
}

const PHONE = /^\d{10}$/;

export async function sendBookingEmail(body: Record<string, unknown>) {
  if (isBot(body)) return { id: "ignored" };
  const f = fields(body, ["firstName", "phoneNumber", "date", "serviceName"], ["message"]);
  check(PHONE.test(f.phoneNumber), "Phone number must be 10 digits");
  check(/^\d{4}-\d{2}-\d{2}$/.test(f.date), "Invalid date");
  check(f.firstName.length <= 100 && f.serviceName.length <= 200, "Field too long");
  const day = await checkDate(f.date).catch(() => null);
  check(!day || day.status === "available", "That date is currently unavailable. Please choose another date.");
  await saveEnquiry("booking", body);
  const looks = lookList(body.looks);
  return send(`New Booking Request - ${f.serviceName}`, "New Booking Request", [
    ["First Name", f.firstName],
    ["Phone Number", f.phoneNumber],
    ["Date", f.date],
    ["Service Name", f.serviceName],
    ...(body.slot ? [["Preferred time", String(body.slot).slice(0, 40)] as [string, string]] : []),
    ["Message", f.message || "No message provided"],
    ...(looks ? [["Selected looks", looks] as [string, string]] : []),
  ]);
}

export async function sendContactEmail(body: Record<string, unknown>) {
  if (isBot(body)) return { id: "ignored" };
  const f = fields(body, ["name", "phone", "subject", "message"]);
  check(PHONE.test(f.phone), "Phone number must be 10 digits");
  check(f.name.length <= 30 && f.subject.length <= 75, "Field too long");
  await saveEnquiry("contact", body);
  return send(`Contact Form - ${f.subject}`, "New Contact Form Submission", [
    ["Name", f.name],
    ["Phone", f.phone],
    ["Subject", f.subject],
    ["Message", f.message],
  ]);
}
