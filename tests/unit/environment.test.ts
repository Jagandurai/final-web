import { afterEach, describe, expect, it, vi } from "vitest";

const destroy = vi.hoisted(() => vi.fn());
vi.mock("cloudinary", () => ({ v2: { config: vi.fn(), uploader: { destroy } } }));

import { appEnv, assertSafeDatabase } from "@/src/server/env";
import { destroyAsset, uploadFolder } from "@/src/server/services/cloudinary";

const LIVE = "mongodb://u:p@a.example.net:27017,b.example.net:27017/?ssl=true";
const DEV = LIVE.replace("/?", "/lovelylooks_dev?");

afterEach(() => {
  process.env.APP_ENV = "test";
  delete process.env.VERCEL_ENV;
  destroy.mockReset();
});

describe("database guard", () => {
  it.each(["development", "staging"])("%s cannot reach the live database", (env) => {
    process.env.APP_ENV = env;
    expect(() => assertSafeDatabase(LIVE)).toThrow(/Blocked/);
    expect(() => assertSafeDatabase(LIVE.replace("/?", "/test?"))).toThrow(/Blocked/);
    expect(() => assertSafeDatabase("mongodb+srv://u:p@c.example.net/beauty_parlour")).toThrow(/Blocked/);
    expect(() => assertSafeDatabase(DEV)).not.toThrow();
  });
  it("tests may only use local databases", () => {
    expect(() => assertSafeDatabase(DEV)).toThrow(/local/);
    expect(() => assertSafeDatabase("mongodb://127.0.0.1:27017/test")).not.toThrow();
  });
  it("treats unknown or preview environments as non-production", () => {
    delete process.env.APP_ENV;
    expect(appEnv()).toBe("development");
    process.env.VERCEL_ENV = "preview";
    expect(appEnv()).toBe("staging");
    process.env.VERCEL_ENV = "production";
    expect(appEnv()).toBe("production");
    expect(() => assertSafeDatabase(LIVE)).not.toThrow();
    process.env.APP_ENV = "prod";
    expect(appEnv()).toBe("development");
  });
});

describe("media isolation", () => {
  const creds = () => {
    process.env.CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_SECRET = "x";
  };
  it("never deletes production media outside production", async () => {
    creds();
    process.env.APP_ENV = "development";
    await destroyAsset("gallery/real-photo");
    expect(destroy).not.toHaveBeenCalled();
    expect(uploadFolder()).toBe("nonprod/gallery");
    await destroyAsset("nonprod/gallery/mine");
    expect(destroy).toHaveBeenCalledWith("nonprod/gallery/mine");
  });
  it("never deletes the original website's media, even in production", async () => {
    creds();
    destroy.mockClear();
    process.env.APP_ENV = "production";
    for (const id of ["gallery/real-photo", "gallery_uploads/old", "app/gallery/../../gallery/real-photo"]) await destroyAsset(id);
    expect(destroy).not.toHaveBeenCalled();
    expect(uploadFolder()).toBe("app/gallery");
    await destroyAsset("app/gallery/mine");
    await destroyAsset("nonprod/gallery/migrated/copy");
    expect(destroy.mock.calls).toEqual([["app/gallery/mine"], ["nonprod/gallery/migrated/copy"]]);
  });
});
