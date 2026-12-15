"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Pilcrow, Redo2, Table, Undo2, Unlink } from "lucide-react";
import { toast } from "react-toastify";
import ImageCropper, { type CropResult } from "./ImageCropper";
import { addPending, previewOf, tokenForPreview } from "./pendingImages";
import { ACCEPT, fileProblem } from "./upload";
import { button, input } from "./ui";
import { escapeHtml } from "@/src/lib/blog";

export type EditorHandle = {
  /** The selected text as HTML, or "" when nothing is selected. */
  getSelection: () => string;
  /** Replaces the selection (or, with none, the whole article) with new HTML. */
  replace: (html: string, whole?: boolean) => void;
};

const toEditor = (html: string) => html.replace(/src="(pending:[a-f0-9]{16})"/g, (m, t) => (previewOf(t) ? `src="${previewOf(t)}"` : m));
const fromEditor = (html: string) => html.replace(/src="(blob:[^"]+)"/g, (m, u) => (tokenForPreview(u) ? `src="${tokenForPreview(u)}"` : m));

const Tool = ({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) => (
  <button type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={`flex h-9 w-9 items-center justify-center rounded-lg border text-gray-700 transition hover:bg-purple-50 ${active ? "border-purple-400 bg-purple-50" : "border-transparent"}`}>
    {children}
  </button>
);

/**
 * A simple writing surface for non-technical editors. Content is sanitized again on the server before
 * it is stored or shown, so what happens here is only a convenience.
 */
const RichTextEditor = forwardRef<EditorHandle, { value: string; onChange: (html: string) => void }>(function RichTextEditor({ value, onChange }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef("");
  const saved = useRef<Range | null>(null);
  const [linkBox, setLinkBox] = useState<{ url: string } | null>(null);
  const [imageBox, setImageBox] = useState<{ blob?: Blob; token?: string; alt: string; caption: string } | null>(null);
  const [crop, setCrop] = useState<Blob | null>(null);

  // Load from outside only when the text really changed from elsewhere (generation, restore), never while typing.
  useEffect(() => {
    if (!box.current || value === last.current) return;
    box.current.innerHTML = toEditor(value);
    last.current = value;
  }, [value]);

  const emit = useCallback(() => {
    if (!box.current) return;
    const html = fromEditor(box.current.innerHTML);
    last.current = html;
    onChange(html);
  }, [onChange]);

  const remember = () => {
    const sel = window.getSelection();
    if (sel?.rangeCount && box.current?.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0).cloneRange();
  };
  const restore = () => {
    box.current?.focus();
    const sel = window.getSelection();
    if (saved.current && sel) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
  };
  const cmd = (name: string, arg?: string) => {
    box.current?.focus();
    document.execCommand(name, false, arg);
    emit();
  };

  useImperativeHandle(ref, () => ({
    getSelection() {
      const sel = window.getSelection();
      const range = saved.current ?? (sel?.rangeCount ? sel.getRangeAt(0) : null);
      if (!range || range.collapsed || !box.current?.contains(range.commonAncestorContainer)) return "";
      const div = document.createElement("div");
      div.appendChild(range.cloneContents());
      return fromEditor(div.innerHTML);
    },
    replace(html, whole) {
      if (whole || !saved.current || saved.current.collapsed) {
        if (box.current) box.current.innerHTML = toEditor(html);
      } else {
        restore();
        document.execCommand("insertHTML", false, toEditor(html));
      }
      emit();
    },
  }));

  const insertTable = () => {
    const cell = (t: string, h?: boolean) => (h ? `<th>${t}</th>` : `<td>${t}</td>`);
    const html = `<table><thead><tr>${cell("Heading", true)}${cell("Heading", true)}${cell("Heading", true)}</tr></thead><tbody>${[1, 2].map(() => `<tr>${cell("&nbsp;")}${cell("&nbsp;")}${cell("&nbsp;")}</tr>`).join("")}</tbody></table><p></p>`;
    cmd("insertHTML", html);
  };

  const applyLink = () => {
    const url = linkBox?.url.trim() ?? "";
    setLinkBox(null);
    restore();
    if (!url) return;
    if (!/^(https?:\/\/|\/(?!\/)|mailto:|tel:)/i.test(url)) return void toast.error("Enter a link that starts with https:// or / (for a page on this website).");
    cmd("createLink", url);
  };

  const insertImage = () => {
    if (!imageBox?.token) return;
    const { token, alt, caption } = imageBox;
    setImageBox(null);
    restore();
    const fig = `<figure><img src="${previewOf(token)}" alt="${escapeHtml(alt)}">${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}</figure><p></p>`;
    cmd("insertHTML", fig);
  };

  const picked = (r: CropResult) => {
    setCrop(null);
    setImageBox({ token: addPending(r.blob, { name: "lovely-looks-blog", width: r.width, height: r.height, lowRes: r.lowRes }), alt: "", caption: "" });
  };

  return (
    <div className="rounded-2xl border border-[#e4dcea] bg-white">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-[#ece6f1] p-1.5" role="toolbar" aria-label="Formatting">
        <Tool label="Undo" onClick={() => cmd("undo")}><Undo2 size={16} /></Tool>
        <Tool label="Redo" onClick={() => cmd("redo")}><Redo2 size={16} /></Tool>
        <span className="mx-1 h-5 w-px bg-[#e4dcea]" />
        <Tool label="Section heading" onClick={() => cmd("formatBlock", "h2")}><Heading2 size={17} /></Tool>
        <Tool label="Sub-heading" onClick={() => cmd("formatBlock", "h3")}><Heading3 size={17} /></Tool>
        <Tool label="Normal paragraph" onClick={() => cmd("formatBlock", "p")}><Pilcrow size={16} /></Tool>
        <span className="mx-1 h-5 w-px bg-[#e4dcea]" />
        <Tool label="Bold" onClick={() => cmd("bold")}><Bold size={16} /></Tool>
        <Tool label="Italic" onClick={() => cmd("italic")}><Italic size={16} /></Tool>
        <Tool label="Bulleted list" onClick={() => cmd("insertUnorderedList")}><List size={17} /></Tool>
        <Tool label="Numbered list" onClick={() => cmd("insertOrderedList")}><ListOrdered size={17} /></Tool>
        <span className="mx-1 h-5 w-px bg-[#e4dcea]" />
        <Tool label="Add link" onClick={() => { remember(); setLinkBox({ url: "" }); }}><Link2 size={16} /></Tool>
        <Tool label="Remove link" onClick={() => cmd("unlink")}><Unlink size={16} /></Tool>
        <Tool label="Insert table" onClick={insertTable}><Table size={16} /></Tool>
        <Tool label="Insert image" onClick={() => { remember(); setImageBox({ alt: "", caption: "" }); }}><ImagePlus size={17} /></Tool>
      </div>

      {linkBox && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#ece6f1] bg-[#fbf9fd] p-2">
          <input className={`${input} min-w-0 flex-1`} autoFocus placeholder="https://… or /service" aria-label="Link address" value={linkBox.url} onChange={(e) => setLinkBox({ url: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } }} />
          <button type="button" className={button} onClick={applyLink}>Add link</button>
          <button type="button" className={button} onClick={() => setLinkBox(null)}>Cancel</button>
        </div>
      )}

      {imageBox && (
        <div className="space-y-2 border-b border-[#ece6f1] bg-[#fbf9fd] p-3">
          {!imageBox.token ? (
            <label className={`${button} cursor-pointer`}>
              <ImagePlus size={15} aria-hidden="true" /> Choose a photograph (1200 × 800 px, 3:2 recommended)
              <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const problem = fileProblem(f);
                if (problem) return void toast.error(problem);
                setCrop(f);
              }} />
            </label>
          ) : (
            <>
              <img src={previewOf(imageBox.token)} alt="" className="max-h-40 rounded-lg" />
              <input className={input} placeholder="Describe the photograph (ALT text, helps Google Images and screen readers)" aria-label="ALT text" value={imageBox.alt} onChange={(e) => setImageBox({ ...imageBox, alt: e.target.value })} />
              <input className={input} placeholder="Caption (optional)" aria-label="Caption" value={imageBox.caption} onChange={(e) => setImageBox({ ...imageBox, caption: e.target.value })} />
              <p className="text-xs text-gray-500">The photograph is added to the website when you save the blog.</p>
              <button type="button" className={button} disabled={!imageBox.alt.trim()} onClick={insertImage}>Insert into article</button>
            </>
          )}
          <button type="button" className={`${button} ml-2`} onClick={() => setImageBox(null)}>Cancel</button>
        </div>
      )}

      <div
        ref={box}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Article"
        className="blog-editor min-h-[22rem] max-h-[70vh] overflow-y-auto p-4 text-[15px] leading-7 outline-none"
        onInput={emit}
        onBlur={() => { remember(); emit(); }}
        onKeyUp={remember}
        onMouseUp={remember}
        onPaste={(e) => {
          // Paste as plain text so formatting from other sites cannot sneak in.
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
      />
      {crop && <ImageCropper source={crop} aspect={3 / 2} recommended={{ width: 1200, height: 800 }} label="Adjust article photograph" onCancel={() => setCrop(null)} onConfirm={picked} />}
    </div>
  );
});

export default RichTextEditor;
