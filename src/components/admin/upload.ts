import { api } from "./ui";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,image/bmp";

export function fileProblem(file: File) {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return "Only photographs can be uploaded";
  if (file.size > MAX_FILE_BYTES) return "Larger than 10 MB";
  return "";
}

export async function hashFile(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Signed upload straight from the browser to Cloudinary, so hosting body limits do not apply. */
export async function uploadToCloud(file: File, name: string, onProgress?: (percent: number) => void) {
  const problem = fileProblem(file);
  if (problem) throw new Error(problem);
  const { url, fields } = await api<{ url: string; fields: Record<string, string> }>("images/sign", "POST", { name });
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append("file", file);

  return new Promise<{ public_id: string; version: number; signature: string; format: string; secure_url: string }>(
    (resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", url);
      request.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      request.onload = () => {
        try {
          const result = JSON.parse(request.responseText);
          if (request.status < 300) resolve(result);
          else reject(new Error(result.error?.message || "Upload failed"));
        } catch {
          reject(new Error("Upload failed"));
        }
      };
      request.onerror = () => reject(new Error("Network error"));
      request.send(form);
    },
  );
}
