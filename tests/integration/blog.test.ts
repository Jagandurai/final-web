import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const destroyed: string[] = [];
vi.mock("@/src/server/services/cloudinary", () => ({
  verifyUpload: (r: { public_id: string }) => ({ public_id: r.public_id, image_url: `https://res.cloudinary.com/democloud/image/upload/v1/${r.public_id}.jpg` }),
  signUpload: vi.fn(),
  uploadFolder: () => "nonprod/gallery",
  ownsAsset: (id: string) => id.startsWith("nonprod/gallery/"),
  destroyAsset: async (id: string) => {
    destroyed.push(id);
  },
}));
vi.mock("@/src/server/services/groq", () => ({
  aiStatus: () => ({ configured: true }),
  generateJson: vi.fn(async (system: string) => {
    if (system.includes("image-generation prompts")) return { ok: true, data: { prompt: "A softly lit studio portrait of a bride with natural makeup, centred composition, warm neutral background, blush and ivory palette, shot on an 85mm lens." } };
    return {
      ok: true,
      data: {
        title: "Skin care before your wedding",
        slug: "skin-care-before-wedding",
        excerpt: "A calm routine for the weeks before the big day.",
        contentHtml: `<p>${"Gentle routines matter. ".repeat(20)}</p><h2>Start early</h2><p>${"Plan ahead. ".repeat(20)}</p><p><a href="https://evil.example/x">bad</a> <a href="/service">services</a></p><script>alert(1)</script>`,
        faqs: [],
        seo: { title: "Skin care before wedding", description: "d".repeat(130), primaryKeyword: "skin care before wedding", secondaryKeywords: ["bridal skin"], relatedPhrases: [] },
        gbp: { postText: "Hello", cta: "Learn more" },
      },
    };
  }),
}));

import * as adminRoute from "@/app/api/admin/[...path]/route";
import { createSessionToken } from "@/src/server/auth/session";
import { AllowedUser } from "@/src/server/models/AllowedUser";
import { Setting } from "@/src/server/models";
import { BlogPost } from "@/src/server/models/blog";
import { discardAssets, movedPost, publicPost, publicPosts, sitemapPosts } from "@/src/server/services/blog.service";
import { generateBlog, imageRequirements } from "@/src/server/services/blog-ai.service";

let server: MongoMemoryServer;
const ADMIN = "admin@example.com";

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("blogtest");
  process.env.SESSION_SECRET = "integration-test-secret-integration-123456";
  process.env.CLOUDINARY_CLOUD_NAME = "democloud";
});
afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});
beforeEach(async () => {
  const { connectDB } = await import("@/src/server/db/mongodb");
  await connectDB();
  await BlogPost.deleteMany({});
  await Setting.deleteMany({});
  await AllowedUser.deleteMany({});
  await AllowedUser.create({ email: ADMIN, role: "admin" });
  destroyed.length = 0;
});

async function admin(method: string, path: string, body?: object, as: string | null = ADMIN) {
  const res = await (adminRoute as unknown as Record<string, (r: Request, c: unknown) => Promise<Response>>)[method](
    new Request(`http://site.test/api/admin/${path}`, {
      method,
      headers: { host: "site.test", "content-type": "application/json", ...(as && { cookie: `ll_session=${createSessionToken(as)}` }) },
      body: body ? JSON.stringify(body) : undefined,
    }),
    { params: Promise.resolve({ path: path.split("?")[0].split("/") }) },
  );
  return { status: res.status, body: await res.json() };
}

const cover = { upload: { public_id: "nonprod/gallery/cover-1", version: 1, signature: "x", format: "jpg" }, alt: "A bride with soft makeup" };
const body = (extra: object = {}) => ({
  idea: "Skin care before wedding", title: "Skin care before your wedding", slug: "skin-care-before-wedding", excerpt: "A calm routine.",
  contentHtml: `<h2>Start early</h2><p>${"Plan ahead and keep it gentle. ".repeat(15)}</p>`, category: "Skin Care",
  seo: { title: "Skin care before wedding", description: "A practical, gentle routine for the weeks before your wedding day.", primaryKeyword: "skin care", canonical: "" },
  cover, ...extra,
});

describe("blog admin", () => {
  it("needs a signed-in staff member", async () => {
    expect((await admin("GET", "blog/posts", undefined, null)).status).toBe(401);
  });

  it("starts a draft from an idea alone and resumes it later", async () => {
    const created = await admin("POST", "blog/posts", { idea: "Bridal makeup preparation" });
    expect(created.status).toBe(200);
    const id = created.body.data.id;
    const saved = await admin("GET", `blog/posts/${id}`);
    expect(saved.body.data.idea).toBe("Bridal makeup preparation");
    expect(saved.body.data.status).toBe("draft");
    expect((await admin("POST", "blog/posts", {})).status).toBe(400);
  });

  it("removes scripts, handlers, unsafe links and outside images from article text", async () => {
    const res = await admin("POST", "blog/posts", {
      idea: "x", contentHtml: `<h1>Big</h1><p onclick="x()">Hi <a href="javascript:alert(1)">bad</a> <a href="/service">ok</a></p><img src="https://evil.example/a.jpg" alt="x"><img src="https://res.cloudinary.com/democloud/image/upload/v1/a.jpg" alt="mine"><script>alert(1)</script><iframe src="https://x"></iframe>`,
    });
    const html = (await admin("GET", `blog/posts/${res.body.data.id}`)).body.data.contentHtml as string;
    expect(html).not.toMatch(/script|onclick|javascript:|iframe|evil\.example|<h1/i);
    expect(html).toContain('href="/service"');
    expect(html).toContain("res.cloudinary.com/democloud");
  });

  it("keeps the live article unchanged while a published blog is edited, until published again", async () => {
    await admin("PATCH", "blog/settings", { enabled: true });
    const id = (await admin("POST", "blog/posts", body())).body.data.id;
    // Publishing needs an explicit confirmation.
    expect((await admin("POST", `blog/posts/${id}/status`, { action: "publish" })).status).toBe(400);
    expect((await admin("POST", `blog/posts/${id}/status`, { action: "publish", confirm: true })).status).toBe(200);
    expect((await publicPost("skin-care-before-wedding"))?.title).toBe("Skin care before your wedding");

    await admin("PATCH", `blog/posts/${id}`, { title: "A new draft title", slug: "new-address" });
    expect((await publicPost("skin-care-before-wedding"))?.title).toBe("Skin care before your wedding");
    expect(await publicPost("new-address")).toBeNull();

    await admin("POST", `blog/posts/${id}/status`, { action: "publish", confirm: true });
    expect((await publicPost("new-address"))?.title).toBe("A new draft title");
    // The old address redirects instead of breaking.
    expect(await publicPost("skin-care-before-wedding")).toBeNull();
    expect(await movedPost("skin-care-before-wedding")).toBe("new-address");
  });

  it("refuses to publish without a cover, and never exposes drafts or unpublished blogs", async () => {
    await admin("PATCH", "blog/settings", { enabled: true });
    const id = (await admin("POST", "blog/posts", body({ cover: null }))).body.data.id;
    expect((await admin("POST", `blog/posts/${id}/status`, { action: "publish", confirm: true })).status).toBe(400);
    expect((await publicPosts({})).total).toBe(0);
    await admin("PATCH", `blog/posts/${id}`, { cover });
    await admin("POST", `blog/posts/${id}/status`, { action: "publish", confirm: true });
    expect((await publicPosts({})).total).toBe(1);
    await admin("POST", `blog/posts/${id}/status`, { action: "unpublish" });
    expect((await publicPosts({})).total).toBe(0);
    expect(await publicPost("skin-care-before-wedding")).toBeNull();
  });

  it("hides everything and leaves the sitemap when the blog is switched off, keeping the data", async () => {
    await admin("PATCH", "blog/settings", { enabled: true });
    const id = (await admin("POST", "blog/posts", body())).body.data.id;
    await admin("POST", `blog/posts/${id}/status`, { action: "publish", confirm: true });
    expect((await sitemapPosts()).map((p) => p.slug)).toEqual(["skin-care-before-wedding"]);
    await admin("PATCH", "blog/settings", { enabled: false });
    expect((await publicPosts({})).total).toBe(0);
    expect(await publicPost("skin-care-before-wedding")).toBeNull();
    expect(await sitemapPosts()).toEqual([]);
    expect(await BlogPost.countDocuments()).toBe(1);
  });

  it("keeps noindex blogs out of the sitemap but reachable", async () => {
    await admin("PATCH", "blog/settings", { enabled: true });
    const id = (await admin("POST", "blog/posts", body({ seo: { ...body().seo, noindex: true } }))).body.data.id;
    await admin("POST", `blog/posts/${id}/status`, { action: "publish", confirm: true });
    expect(await sitemapPosts()).toEqual([]);
    expect(await publicPost("skin-care-before-wedding")).not.toBeNull();
  });

  it("publishes scheduled blogs by the clock alone, with no timer", async () => {
    await admin("PATCH", "blog/settings", { enabled: true });
    const id = (await admin("POST", "blog/posts", body())).body.data.id;
    const past = await admin("POST", `blog/posts/${id}/status`, { action: "schedule", confirm: true, publishAt: new Date(Date.now() - 3600_000).toISOString() });
    expect(past.status).toBe(400);
    const when = new Date(Date.now() + 3600_000).toISOString();
    expect((await admin("POST", `blog/posts/${id}/status`, { action: "schedule", confirm: true, publishAt: when })).status).toBe(200);
    expect((await publicPosts({})).total).toBe(0);
    // Time passes: the stored date arrives.
    await BlogPost.updateOne({ _id: id }, { $set: { publishAt: new Date(Date.now() - 1000) } });
    expect((await publicPosts({})).total).toBe(1);
  });

  it("filters the admin list and duplicates as a fresh draft", async () => {
    const a = (await admin("POST", "blog/posts", body())).body.data.id;
    await admin("POST", "blog/posts", body({ title: "Bridal hairstyles", slug: "bridal-hairstyles", category: "Bridal Hairstyles" }));
    expect((await admin("GET", "blog/posts?q=hairstyle")).body.data).toHaveLength(1);
    expect((await admin("GET", "blog/posts?category=Skin%20Care")).body.data).toHaveLength(1);
    expect((await admin("GET", "blog/posts?status=published")).body.data).toHaveLength(0);
    const copy = await admin("POST", `blog/posts/${a}/duplicate`, {});
    expect(copy.body.data.status).toBe("draft");
    expect(copy.body.data.slug).not.toBe("skin-care-before-wedding");
    expect((await admin("DELETE", `blog/posts/${a}`)).status).toBe(200);
    expect(destroyed).toEqual([]); // deleting a blog never deletes photographs
  });

  it("rejects a slug that another blog uses", async () => {
    await admin("POST", "blog/posts", body());
    expect((await admin("POST", "blog/posts", body())).status).toBe(409);
  });
});

describe("AI helpers", () => {
  it("writes an article from an idea, with only allowed links and no external ones", async () => {
    const r = await generateBlog({ idea: "Skin care before wedding" });
    expect(r.contentHtml).not.toMatch(/evil\.example|<script|<h1/i);
    expect(r.contentHtml).toContain('href="/service"');
    expect(r.slug).toBe("skin-care-before-wedding");
  });

  it("always states the exact size, ratio and no-text rule in an image prompt", async () => {
    const cover = imageRequirements("cover");
    expect(cover).toContain("1600 × 900 pixels");
    expect(cover).toContain("16:9");
    expect(cover).toMatch(/No logos|watermarks/);
    expect(cover).toMatch(/Text in the image: none/);
    expect(imageRequirements("article")).toContain("1200 × 800 pixels");
    expect(imageRequirements("social")).toContain("1200 × 630 pixels");
    expect(imageRequirements("gbp")).toContain("1200 × 900 pixels");
    const res = await admin("POST", "blog/ai/image-prompt", { purpose: "gbp", title: "Skin care" });
    expect(res.body.data.prompt).toContain("1200 × 900 pixels");
    expect((await admin("POST", "blog/ai/image-prompt", { purpose: "nope", title: "x" })).status).toBe(400);
  });
});

describe("photograph clean-up", () => {
  it("removes only unreferenced assets this app created", async () => {
    await admin("PATCH", "blog/settings", { enabled: true });
    await admin("POST", "blog/posts", body());
    const res = await discardAssets(["nonprod/gallery/cover-1", "nonprod/gallery/orphan-9", "gallery/production-original"]);
    expect(res.removed).toEqual(["nonprod/gallery/orphan-9"]);
    expect(destroyed).toEqual(["nonprod/gallery/orphan-9"]);
  });
});
