import { v2 as cloudinary } from "cloudinary";
import { randomBytes } from "node:crypto";
import { appEnv, requireEnv } from "@/src/server/env";
import { ApiError } from "@/src/server/http/errors";
import { slugify } from "@/src/lib/shared";

/** Outside production everything lives under this prefix. */
export const NONPROD_FOLDER = "nonprod/gallery";
/** Production uploads. The original website's `gallery/` folder is never written to or deleted from. */
export const PRODUCTION_FOLDER = "app/gallery";
/** Copies made by scripts/migrate-production-gallery.ts. */
export const MIGRATED_FOLDER = "nonprod/gallery/migrated";

export const uploadFolder = () => (appEnv() === "production" ? PRODUCTION_FOLDER : NONPROD_FOLDER);

/** True only for assets this application made. Applies in every environment. */
export function ownsAsset(publicId: string) {
  const folders = appEnv() === "production" ? [PRODUCTION_FOLDER, MIGRATED_FOLDER] : [NONPROD_FOLDER];
  return !publicId.split("/").includes("..") && folders.some((folder) => publicId.startsWith(`${folder}/`));
}

const FORMATS = "jpg,jpeg,png,gif,webp,avif,heic,heif,bmp";
/** Applied by Cloudinary on arrival: caps dimensions and drops camera/location metadata. */
const INCOMING = "c_limit,h_2400,w_2400/q_auto:good";

function client() {
  cloudinary.config({
    cloud_name: requireEnv("CLOUDINARY_CLOUD_NAME"),
    api_key: requireEnv("CLOUDINARY_API_KEY"),
    api_secret: requireEnv("CLOUDINARY_API_SECRET"),
  });
  return cloudinary;
}

/** Parameters for a direct browser-to-Cloudinary upload. The secret never leaves the server. */
export function signUpload(name: unknown) {
  const base = slugify(String(name ?? "")) || "look";
  const params = {
    allowed_formats: FORMATS,
    public_id: `${uploadFolder()}/${base}-lovely-looks-${randomBytes(4).toString("hex")}`,
    timestamp: Math.floor(Date.now() / 1000),
    transformation: INCOMING,
  };
  const signature = client().utils.api_sign_request(params, requireEnv("CLOUDINARY_API_SECRET"));
  return {
    url: `https://api.cloudinary.com/v1_1/${requireEnv("CLOUDINARY_CLOUD_NAME")}/image/upload`,
    fields: { ...params, signature, api_key: requireEnv("CLOUDINARY_API_KEY") },
  };
}

/** Accepts only a result Cloudinary signed for our folder, and builds the URL ourselves. */
export function verifyUpload(result: unknown) {
  const { public_id, version, signature, format } = (result ?? {}) as Record<string, unknown>;
  const id = String(public_id ?? "");
  const expected = client().utils.api_sign_request(
    { public_id: id, version: Number(version) },
    requireEnv("CLOUDINARY_API_SECRET"),
  );
  if (!id.startsWith(`${uploadFolder()}/`) || expected !== signature || !FORMATS.split(",").includes(String(format))) {
    throw new ApiError(400, "Upload could not be verified");
  }
  return {
    public_id: id,
    image_url: `https://res.cloudinary.com/${requireEnv("CLOUDINARY_CLOUD_NAME")}/image/upload/v${Number(version)}/${id}.${format}`,
  };
}

export async function destroyAsset(publicId: string) {
  if (!ownsAsset(publicId)) {
    console.warn(`Kept Cloudinary asset (not created by this application, APP_ENV=${appEnv()}): ${publicId}`);
    return;
  }
  await client().uploader.destroy(publicId);
}
