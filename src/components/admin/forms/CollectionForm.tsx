"use client";

import DateInput from "@/src/components/DateInput";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Wizard from "@/src/components/admin/Wizard";
import Picker, { type PickedImage } from "@/src/components/admin/Picker";
import { api, ask, attempt, Check, Field, input, State, useApi } from "@/src/components/admin/ui";
import { usePhotoUrls, yesNo } from "@/src/components/admin/parts";
import { Organiser, ShareActions, WhatsAppPreview } from "@/src/components/admin/CollectionParts";
import { buildMessage, niceDate, thumb } from "@/src/lib/shared";

type Collection = {
  id: string; name: string; customerRef: string; description: string; imageIds: string[]; coverId: string | null;
  active: boolean; expiresAt: string | null; token: string; shareTitle: string; shareDescription: string; shareMessage: string;
};
type Settings = { settings: { business: { name: string }; messages: { collection: string } } };

const saved = (r: { id?: string; _id?: string }) => r.id ?? r._id ?? "";

function Form({ collection, fromCategory }: { collection: Partial<Collection>; fromCategory?: { name: string; ids: string[] } }) {
  const settings = useApi<Settings>("settings").data?.settings;
  const [start] = useState(() => ({
    name: collection.name ?? fromCategory?.name ?? "",
    customerRef: collection.customerRef ?? "",
    description: collection.description ?? "",
    imageIds: collection.imageIds ?? fromCategory?.ids ?? [],
    coverId: collection.coverId ?? null,
    active: collection.active ?? true,
    expiresAt: collection.expiresAt?.slice(0, 10) ?? "",
    shareTitle: collection.shareTitle ?? "",
    shareDescription: collection.shareDescription ?? "",
    shareMessage: collection.shareMessage ?? "",
  }));
  const [form, setForm] = useState(start);
  const { urls, remember, ensure } = usePhotoUrls(start.imageIds);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const setIds = (imageIds: string[]) => setForm((f) => ({ ...f, imageIds, coverId: f.coverId && imageIds.includes(f.coverId) ? f.coverId : null }));
  const toggle = (image: PickedImage) => {
    remember(image);
    setIds(form.imageIds.includes(image.id) ? form.imageIds.filter((i) => i !== image.id) : [...form.imageIds, image.id]);
  };
  const toggleMany = (images: PickedImage[], add: boolean) => {
    images.forEach(remember);
    const ids = images.map((i) => i.id);
    const next = add ? [...new Set([...form.imageIds, ...ids])] : form.imageIds.filter((i) => !ids.includes(i));
    setIds(next);
    if (add) ensure(ids.filter((id) => !urls[id]));
  };

  // A category's photographs arrive without thumbnails; load them.
  useEffect(() => {
    if (fromCategory) ensure(fromCategory.ids);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const business = settings?.business.name || "Lovely Looks";
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = collection.token ? `${origin}/collection/${collection.token}` : `${origin}/collection/(created when saved)`;
  const cover = urls[form.coverId && form.imageIds.includes(form.coverId) ? form.coverId : form.imageIds[0]] ?? "";
  const defaultMessage = settings?.messages.collection ?? "";
  const messageText = form.shareMessage || defaultMessage;
  const message = buildMessage(messageText, { url, name: form.name, category: form.name, count: form.imageIds.length, business });
  const shareTitle = form.shareTitle || (form.name ? `${form.name} | ${business}` : business);
  const shareDescription = form.shareDescription || form.description || "Explore our beautiful bridal makeup and hairstyle looks.";

  const body = () => ({ ...form, expiresAt: form.expiresAt ? `${form.expiresAt}T23:59:59+05:30` : null });
  const send = () => api<{ id?: string; _id?: string }>(collection.id ? `collections/${collection.id}` : "collections", collection.id ? "PATCH" : "POST", body());

  const preview = (
    <WhatsAppPreview cover={cover} title={shareTitle} description={shareDescription} url={url} message={message} />
  );

  return (
    <Wizard
      title={collection.id ? "Edit collection" : fromCategory ? `Customise ${fromCategory.name}` : "New collection"}
      backHref="/admin/share"
      dirty={JSON.stringify(form) !== JSON.stringify(start)}
      submitLabel="Save collection"
      quickSave
      onSubmit={() => attempt(send, "Collection saved. Customers see the changes on the same link.")}
      secondary={{
        label: "Save and share",
        run: async () => {
          let id = "";
          const ok = await attempt(async () => { id = saved(await send()); }, "Collection saved");
          return ok && id ? `/admin/share?share=${id}` : false;
        },
      }}
      onDelete={collection.id ? async () => {
        if (!(await ask("Delete this collection? Its link stops working. The photographs stay in your gallery.", "Delete"))) return false;
        return attempt(() => api(`collections/${collection.id}`, "DELETE"), "Collection deleted");
      } : undefined}
      reviewTop={(
        <div className="grid gap-3 rounded-2xl border border-[#ece6f1] bg-white p-4 sm:grid-cols-[10rem_1fr]">
          {cover ? <img src={thumb(cover, 400)} alt="Cover" className="w-full rounded-xl object-contain" style={{ background: "#f6f1f9" }} /> : <div className="rounded-xl bg-gray-100 p-6 text-center text-xs text-gray-500">No cover yet</div>}
          <div className="text-sm">
            <p className="text-base font-bold">{form.name || "Untitled collection"}</p>
            <p className="text-gray-600">{form.imageIds.length} photographs · {form.active ? "Link active" : "Link switched off"}</p>
            <div className="mt-3">{preview}</div>
            {collection.token && <div className="mt-3"><ShareActions title={shareTitle} message={message} url={url} cover={cover} previewUrl={`/collection/${collection.token}`} /><p className="mt-1 text-xs text-gray-500">These use the last saved version.</p></div>}
          </div>
        </div>
      )}
      steps={[
        {
          title: "Details",
          validate: () => (form.name.trim() ? "" : "Enter a collection name"),
          summary: [["Collection name", form.name], ["Customer reference (private)", form.customerRef], ["Description", form.description]],
          content: (
            <>
              <Field label="Collection name" required hint="Shown on the shared page and in the link preview. Do not put a customer's name here."><input className={input} maxLength={100} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="Customer name or reference (optional)" hint="For your own reference. Never shown to the recipient or used in the link preview."><input className={input} value={form.customerRef} onChange={(e) => set({ customerRef: e.target.value })} /></Field>
              <Field label="Description (optional)" hint="Shown under the title on the shared page."><textarea className={input} rows={3} maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            </>
          ),
        },
        {
          title: "Photographs",
          hint: "Search the gallery and tick photographs to add. Tick them again to take them out.",
          validate: () => (form.imageIds.length ? "" : "Choose at least one photograph"),
          summary: [["Photographs", `${form.imageIds.length} selected`]],
          content: (
            <>
              <p className="text-sm font-semibold">{form.imageIds.length} selected</p>
              <Picker chosen={form.imageIds} onToggle={toggle} onToggleMany={toggleMany} />
            </>
          ),
        },
        {
          title: "Organise and cover",
          hint: "Set the order customers see and choose the cover used for the preview.",
          summary: [["Order", `${form.imageIds.length} photographs`], ["Cover", cover ? <img key="c" src={thumb(cover, 120)} alt="" className="h-16 rounded-lg" /> : "First photograph"]],
          content: <Organiser ids={form.imageIds} urls={urls} cover={form.coverId} onChange={setIds} onCover={(coverId) => set({ coverId })} />,
        },
        {
          title: "Share settings",
          summary: [["Share title", shareTitle], ["Share description", shareDescription], ["Message", message], ["Expires on", form.expiresAt ? niceDate(form.expiresAt) : "Never"], ["Link is active", yesNo(form.active)]],
          content: (
            <>
              <Field label="Share title" hint="The headline in the WhatsApp preview."><input className={input} maxLength={100} placeholder={shareTitle} value={form.shareTitle} onChange={(e) => set({ shareTitle: e.target.value })} /></Field>
              <Field label="Share description" hint="One short line under the title."><input className={input} maxLength={200} placeholder={shareDescription} value={form.shareDescription} onChange={(e) => set({ shareDescription: e.target.value })} /></Field>
              <Field label="WhatsApp message" hint="Variables: {name} {category} {count} {business} {collectionUrl}. The link is added at the end if you leave out {collectionUrl}. The default comes from Settings, Sharing messages.">
                <textarea className={input} rows={5} value={messageText} onChange={(e) => set({ shareMessage: e.target.value })} />
              </Field>
              {form.shareMessage && <button type="button" className="text-xs font-semibold text-purple-700 underline" onClick={() => set({ shareMessage: "" })}>Use the default message</button>}
              {preview}
              <Field label="Expires on (optional)"><DateInput  className={input} value={form.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} /></Field>
              <Check label="Link is active" checked={form.active} onChange={(active) => set({ active })} />
            </>
          ),
        },
      ]}
    />
  );
}

export default function CollectionForm({ id }: { id: string }) {
  const { data, error } = useApi<Collection[]>("collections");
  const categoryId = useSearchParams().get("category") ?? "";
  const categories = useApi<{ id: string; name: string }[]>("categories");
  const ids = useApi<{ ids: string[] }>(categoryId && id === "new" ? `images?${new URLSearchParams({ category: categoryId, status: "published", idsOnly: "1" })}` : "categories");
  const found = data?.find((c) => c.id === id);
  if (id === "new" && categoryId) {
    const category = categories.data?.find((c) => c.id === categoryId);
    if (!category || !ids.data || !("ids" in ids.data)) return <State loading={!categories.error} error={categories.error} />;
    return <Form collection={{}} fromCategory={{ name: category.name, ids: ids.data.ids }} />;
  }
  if (id === "new") return <Form collection={{}} />;
  if (!found) return <State loading={!data && !error} error={error || (data ? "Collection not found" : "")} />;
  return <Form collection={found} />;
}
