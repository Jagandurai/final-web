import mongoose, { Schema, type Model } from "mongoose";
import { toJSONOptions } from "./transform";
import { STATUSES } from "@/src/lib/blog";

const image = { url: { type: String, default: "" }, publicId: { type: String, default: "" }, alt: { type: String, default: "" } };

const schema = new Schema(
  {
    // ---- Working copy: what the admin is editing. Never shown publicly. ----
    idea: { type: String, default: "" },
    instructions: { type: String, default: "" },
    category: { type: String, default: "", index: true },
    audience: { type: String, default: "" },
    language: { type: String, default: "English" },
    tone: { type: String, default: "" },
    length: { type: String, default: "medium" },
    title: { type: String, default: "", trim: true },
    slug: { type: String, default: "" },
    previousSlugs: { type: [String], default: [], index: true },
    excerpt: { type: String, default: "" },
    contentHtml: { type: String, default: "" },
    faqs: { type: [{ question: String, answer: String, _id: false }], default: [] },
    cover: { type: new Schema(image, { _id: false }), default: null },
    seo: {
      title: { type: String, default: "" }, description: { type: String, default: "" }, primaryKeyword: { type: String, default: "" },
      secondaryKeywords: { type: [String], default: [] }, relatedPhrases: { type: [String], default: [] }, canonical: { type: String, default: "" },
      ogTitle: { type: String, default: "" }, ogDescription: { type: String, default: "" }, ogImage: { type: new Schema(image, { _id: false }), default: null },
      noindex: { type: Boolean, default: false },
    },
    imagePrompts: { type: [{ purpose: String, prompt: String, section: String, _id: false }], default: [] },
    gbp: { postText: { type: String, default: "" }, cta: { type: String, default: "" }, imagePrompt: { type: String, default: "" }, useUtm: { type: Boolean, default: true } },
    generatedHash: { type: String, default: "" },
    status: { type: String, enum: STATUSES, default: "draft", index: true },
    publishAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null, index: true },
    // ---- Live snapshot: the only thing the public site reads. Replaced only by an explicit publish. ----
    live: { type: Schema.Types.Mixed, default: null },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true, minimize: false },
);
schema.index({ "live.slug": 1 }, { unique: true, partialFilterExpression: { "live.slug": { $type: "string" } } });
schema.index({ slug: 1 }, { unique: true, partialFilterExpression: { slug: { $type: "string", $gt: "" } } });
schema.index({ status: 1, publishAt: 1 });
schema.index({ category: 1, publishedAt: -1 });
schema.set("toJSON", toJSONOptions);

export const BlogPost = (mongoose.models.BlogPost || mongoose.model("BlogPost", schema)) as unknown as Model<Record<string, any>>;
