"use client";

import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { ImagePlus } from "lucide-react";
import Wizard from "@/src/components/admin/Wizard";
import { api, Check, useApi } from "@/src/components/admin/ui";
import { ACCEPT, fileProblem, hashFile, uploadToCloud } from "@/src/components/admin/upload";
import { categoryOptions, Chips, names, tagOptions, tagsFor, yesNo, type Category, type Tag } from "@/src/components/admin/parts";

type Job = { key: string; file: File; progress: number; state: "waiting" | "uploading" | "done" | "failed" | "skipped"; note: string };

export default function UploadForm() {
  const categories = useApi<Category[]>("categories").data ?? [];
  const tags = useApi<Tag[]>("tags").data ?? [];
  const options = categoryOptions(categories.filter((c) => c.enabled));
  const [chosen, setChosen] = useState<string[]>([]);
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [publish, setPublish] = useState(true);
  const [review, setReview] = useState(true);
  const created = useRef<string[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const counter = useRef(0);

  const add = (files: FileList | null) => {
    const added = Array.from(files ?? []).map((file): Job => {
      const problem = fileProblem(file);
      return { key: `${counter.current++}-${file.name}`, file, progress: 0, state: problem ? "skipped" : "waiting", note: problem };
    });
    setJobs((current) => [...current, ...added]);
  };
  const patch = (key: string, change: Partial<Job>) => setJobs((current) => current.map((j) => (j.key === key ? { ...j, ...change } : j)));
  const pending = jobs.filter((j) => j.state === "waiting" || j.state === "failed");

  const upload = async () => {
    setBusy(true);
    const name = categories.find((c) => c.id === chosen[0])?.name ?? "look";
    const queue = [...pending];
    const seen = new Set<string>();
    let failed = 0;
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const { key, file } = job;
        try {
          const hash = await hashFile(file);
          const existing = await api<string[]>("images/duplicates", "POST", { hashes: [hash] });
          if (existing.length || seen.has(hash)) {
            patch(key, { state: "skipped", note: "Already in the gallery" });
            continue;
          }
          seen.add(hash);
          patch(key, { state: "uploading", note: "" });
          const result = await uploadToCloud(file, name, (progress) => patch(key, { progress }));
          const saved = await api<{ id: string }>("images", "POST", { upload: result, hash, categories: chosen, tags: chosenTags, published: publish });
          created.current.push(saved.id);
          patch(key, { state: "done", progress: 100 });
        } catch (error) {
          failed++;
          patch(key, { state: "failed", note: (error as Error).message });
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy(false);
    if (failed) toast.error(`${failed} photo(s) failed. Submit again to retry them.`);
    else toast.success("Upload finished");
    // The gallery list opens a review of AI suggestions for what was just uploaded.
    if (review && created.current.length) sessionStorage.setItem("ll_review_ids", JSON.stringify(created.current.slice(0, 200)));
    if (!failed) created.current = [];
    return !failed;
  };

  const list = (
    <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
      {jobs.map((j) => (
        <li key={j.key} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
          <span className="min-w-0 flex-1 truncate">{j.file.name}</span>
          {j.state === "uploading" && <progress value={j.progress} max={100} className="w-20" />}
          <span className={j.state === "failed" ? "text-red-700" : "text-gray-500"}>{j.note || j.state}</span>
          {!busy && j.state !== "done" && (
            <button type="button" aria-label={`Remove ${j.file.name}`} className="h-8 w-8 text-red-700" onClick={() => setJobs((c) => c.filter((x) => x.key !== j.key))}>✕</button>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <Wizard
      title="Upload images"
      quickSave={false}
      backHref="/admin/gallery"
      dirty={jobs.length > 0}
      busy={busy}
      onSubmit={upload}
      steps={[
        {
          title: "Photos",
          hint: "Up to 10 MB each.",
          validate: () => (pending.length ? "" : "Choose at least one photograph"),
          summary: [
            ["Photos to upload", String(pending.length)],
            ["Files", list],
          ],
          content: (
            <>
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  add(e.dataTransfer.files);
                }}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-purple-300 bg-purple-50/50 p-8 text-center"
              >
                <ImagePlus size={32} aria-hidden="true" className="text-purple-700" />
                <span className="font-semibold text-purple-800">Choose photos</span>
                <span className="text-xs text-gray-500">or drag and drop here</span>
                <input type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
              </label>
              {list}
            </>
          ),
        },
        {
          title: "Organise",
          validate: () => (chosen.length ? "" : "Choose at least one category"),
          summary: [
            ["Categories", names(options, chosen)],
            ["Tags", names(tagOptions(tags), chosenTags)],
          ],
          content: (
            <>
              <Chips label="Categories" options={options} value={chosen} onChange={setChosen} />
              {tags.length > 0 && <Chips label="Tags (optional)" options={tagOptions(tagsFor(tags, categories, chosen, chosenTags))} value={chosenTags} onChange={setChosenTags} />}
            </>
          ),
        },
        {
          title: "Publishing",
          summary: [["Publish immediately", yesNo(publish)], ["Review AI suggestions afterwards", yesNo(review)]],
          content: (
            <>
              <Check label="Publish immediately" checked={publish} onChange={setPublish} />
              <Check label="Suggest title, description, ALT text, categories and tags with AI after upload (you approve everything)" checked={review} onChange={setReview} />
            </>
          ),
        },
      ]}
    />
  );
}
