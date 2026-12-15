"use client";

import { useRef, useState } from "react";
import { toast } from "react-toastify";
import ShareSheet, { type ShareRequest } from "@/src/components/Gallery/ShareSheet";
import { useSettings } from "@/src/context/SettingsContext";
import { whatsappLink } from "@/src/lib/shared";
import { canNativeShare, copyToClipboard, shareMessage, trackShare, type ShareAction, type ShareTarget } from "@/src/lib/sharing";

/**
 * The three sharing actions, behind one implementation. Render `sheet` once wherever the hook is used:
 * it is the compact menu shown when the device has no share sheet of its own.
 */
export function useShare() {
  const { messages, business } = useSettings();
  const [sheet, setSheet] = useState<ShareRequest | null>(null);
  const locked = useRef(false);

  const run = async (action: ShareAction, target: ShareTarget): Promise<boolean> => {
    if (locked.current) return false; // a second tap must not create a second collection
    locked.current = true;
    // WhatsApp is opened inside the tap, so a link created afterwards does not trip the pop-up blocker.
    const tab = action === "whatsapp" && !target.url ? window.open("", "_blank") : null;
    try {
      const resolved = target.url ? { url: target.url, token: undefined } : await target.resolveUrl!();
      const text = shareMessage(target, resolved.url, messages, business.name);
      const ref = target.ref || resolved.token || "";

      if (action === "copy") {
        const ok = await copyToClipboard(resolved.url);
        if (ok) toast.success("Link copied successfully", { toastId: "share-copy" });
        trackShare("copy", target.kind, ref);
        return ok;
      }

      if (action === "whatsapp") {
        // No number: the visitor chooses who receives it. The salon's own number is only for enquiries.
        const href = whatsappLink(text);
        if (tab) {
          tab.opener = null;
          tab.location.href = href;
        } else {
          window.open(href, "_blank", "noopener,noreferrer");
        }
        trackShare("whatsapp", target.kind, ref);
        return true;
      }

      if (canNativeShare()) {
        try {
          await navigator.share({ title: target.title || business.name, text });
          trackShare("share", target.kind, ref);
          return true;
        } catch (error) {
          if ((error as Error).name === "AbortError") return false; // the visitor closed it: not an error
        }
      }
      setSheet({
        url: resolved.url,
        title: target.title || business.name,
        text,
        images: target.images,
        onAction: (what) => trackShare(what === "whatsapp" ? "whatsapp" : what === "image" ? "share" : "copy", target.kind, ref),
      });
      return true;
    } catch (error) {
      tab?.close();
      toast.error((error as Error).message || "Could not prepare the link");
      return false;
    } finally {
      locked.current = false;
    }
  };

  return { run, sheet: sheet ? <ShareSheet request={sheet} onClose={() => setSheet(null)} /> : null };
}
