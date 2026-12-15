"use client";

import { ChevronDown } from "lucide-react";
import Select from "@/src/components/admin/Select";

import { useState } from "react";
import SettingsForm from "@/src/components/admin/SettingsForm";
import BusinessSettings from "@/src/components/admin/BusinessSettings";
import MessageSettings from "@/src/components/admin/MessageSettings";
import AssistantSettings from "@/src/components/admin/AssistantSettings";
import { api, attempt, button, card, input, primary, State, Tabs, useApi, ask } from "@/src/components/admin/ui";
import { Banner } from "@/src/components/admin/charts";

type Account = { id: string; email: string; name: string; role: string; isActive: boolean };

function Accounts() {
  const { data, error, loading, reload } = useApi<Account[]>("users");
  const [form, setForm] = useState({ email: "", name: "", role: "editor" });
  const change = async (id: string, patch: object) => {
    if (await attempt(() => api(`users/${id}`, "PATCH", patch), "Saved")) reload();
  };
  return (
    <div>
      <p className="mb-3 text-xs text-gray-500">People sign in with Google. Editors manage content; administrators also manage settings and accounts.</p>
      <form
        className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await attempt(() => api("users", "POST", form), "Account added")) {
            setForm({ email: "", name: "", role: "editor" });
            reload();
          }
        }}
      >
        <input className={input} type="email" required placeholder="Google email" aria-label="Google email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className={input} placeholder="Name" aria-label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Select className={input} aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="editor">Editor</option>
          <option value="admin">Administrator</option>
        </Select>
        <button className={`${primary} w-full`}>Add account</button>
      </form>
      <State loading={loading && !data} error={error} />
      <ul className="divide-y">
        {data?.map((user) => (
          <li key={user.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="min-w-0 break-all">{user.email}{user.name && ` · ${user.name}`}{!user.isActive && " · deactivated"}</span>
            <span className="flex flex-wrap gap-2">
              <Select className={`${input} !w-auto`} aria-label={`Role for ${user.email}`} value={user.role} onChange={(e) => change(user.id, { role: e.target.value })}>
                <option value="editor">Editor</option>
                <option value="admin">Administrator</option>
              </Select>
              <button type="button" className={button} onClick={async () => (await ask(`${user.isActive ? "Deactivate" : "Reactivate"} ${user.email}?`, user.isActive ? "Deactivate" : "Reactivate")) && change(user.id, { isActive: !user.isActive })}>
                {user.isActive ? "Deactivate" : "Reactivate"}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Entry = { id: string; email: string; action: string; at: string };

const THINGS: Record<string, string> = {
  "settings/seo": "SEO settings", "settings/site": "site settings", "settings/content": "website content", "blog/settings": "blog settings",
  "blog/posts": "a blog post", collections: "a collection", categories: "a category", tags: "a tag", images: "a photo", albums: "an album", users: "an account",
};
const VERBS: Record<string, [string, string]> = { POST: ["Added", "bg-emerald-100 text-emerald-800"], PATCH: ["Updated", "bg-sky-100 text-sky-800"], PUT: ["Updated", "bg-sky-100 text-sky-800"], DELETE: ["Deleted", "bg-rose-100 text-rose-800"] };

/** "PATCH blog/posts/6b21…/status" becomes a label a person can read. */
function describe(action: string) {
  const [method = "", path = ""] = action.split(" ");
  const [verb, tone] = VERBS[method] ?? [method, "bg-gray-100 text-gray-700"];
  const parts = path.split("/").filter((x) => !/^[a-f0-9]{24}$/.test(x));
  const status = parts[parts.length - 1] === "status" ? parts.pop() : "";
  const key = parts.join("/");
  const what = THINGS[key] ?? THINGS[parts[0]] ?? key.replace(/\//g, " ");
  return { verb: status ? "Status" : verb, what, tone };
}

const ago = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

function Activity() {
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<{ items: Entry[]; total: number; pages: number; page: number }>(`activity?page=${page}`);
  return (
    <div>
      <p className="mb-3 text-xs text-gray-500">Changes made by your team. Entries older than 3 months are deleted automatically. Tap a row for the full record.</p>
      <State loading={loading && !data} error={error} empty={data?.items.length === 0 && "No activity yet."} />
      {data && data.items.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#eadcf5]">
          <div className="hidden grid-cols-[11rem_6.5rem_minmax(0,1fr)_minmax(0,14rem)_1rem] gap-3 bg-[#f3e8fb] px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#4a1063] md:grid">
            <span>Time</span><span>Action</span><span>What changed</span><span>By</span><span />
          </div>
          <ul className="divide-y divide-[#eadcf5]">
            {data.items.map((entry) => {
              const { verb, what, tone } = describe(entry.action);
              const when = new Date(entry.at);
              return (
                <li key={entry.id}>
                  <details className="group">
                    <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 hover:bg-[#faf6fd] md:grid-cols-[11rem_6.5rem_minmax(0,1fr)_minmax(0,14rem)_1rem] md:px-4 [&::-webkit-details-marker]:hidden">
                      <span className={`order-1 w-20 rounded-full px-2 py-0.5 text-center text-xs font-bold md:order-2 md:w-auto ${tone}`}>{verb}</span>
                      <span className="order-2 min-w-0 truncate text-sm font-semibold text-gray-900 md:order-3">{what}</span>
                      <ChevronDown size={16} aria-hidden="true" className="order-3 text-gray-400 transition group-open:rotate-180 md:order-5" />
                      <time className="order-4 col-span-3 text-xs text-gray-500 md:order-1 md:col-span-1 md:text-sm md:text-gray-700" title={ago(entry.at)}>
                        {when.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, {when.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      </time>
                      <span className="order-5 col-span-3 truncate text-xs text-gray-500 md:order-4 md:col-span-1 md:text-sm">{entry.email}</span>
                    </summary>
                    <pre className="mx-3 mb-3 overflow-x-auto rounded-lg bg-[#1d0b2b] p-3 text-xs leading-5 text-[#e9d8f5] md:mx-4">{JSON.stringify({ ...entry, at: when.toISOString() }, null, 2)}</pre>
                  </details>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {data && data.pages > 1 && (
        <nav className="mt-3 flex items-center justify-between gap-2" aria-label="Activity pages">
          <button type="button" className={button} disabled={data.page <= 1 || loading} onClick={() => setPage(data.page - 1)}>Previous</button>
          <span className="text-center text-xs text-gray-500">Page {data.page} of {data.pages} · {data.total} entries</span>
          <button type="button" className={button} disabled={data.page >= data.pages || loading} onClick={() => setPage(data.page + 1)}>Next</button>
        </nav>
      )}
    </div>
  );
}

const tabs = ["Business", "Gallery", "Sharing messages", "Beauty Assistant", "Accounts", "Activity"];

export default function SettingsPage() {
  const [tab, setTab] = useState("Business");
  return (
    <>
      <Banner title="Settings" text="Business details, messages and team. Only administrators can save." />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
            <div className={["Business", "Sharing messages", "Beauty Assistant"].includes(tab) ? "" : card}>
        {tab === "Business" && <BusinessSettings />}
        {tab === "Gallery" && <SettingsForm key="g" endpoint="site" section="gallery" />}
        {tab === "Sharing messages" && <MessageSettings />}
        {tab === "Beauty Assistant" && <AssistantSettings />}
        {tab === "Accounts" && <Accounts />}
        {tab === "Activity" && <Activity />}
      </div>
    </>
  );
}
