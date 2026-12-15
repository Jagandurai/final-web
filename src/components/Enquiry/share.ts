import { copyToClipboard, publicUrl } from "@/src/lib/sharing";

/** One link for a set of photographs, through the existing collection service (the same selection always gets the same link). */
export async function createShareLink(imageIds: string[]) {
  const res = await fetch("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ imageIds: [...new Set(imageIds)].slice(0, 200) }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Could not create the link");
  const token: string = body.data.token;
  return { token, url: publicUrl(`/collection/${token}`) };
}

export const copyText = copyToClipboard;
