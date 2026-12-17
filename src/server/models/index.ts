import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { toJSONOptions } from "./transform";

function define<S extends Schema>(name: string, schema: S) {
  schema.set("toJSON", toJSONOptions);
  // In development a hot reload keeps the old model alive, so a schema edit (for example a new enum value) would be ignored.
  if (process.env.NODE_ENV !== "production" && mongoose.models[name]) mongoose.deleteModel(name);
  return (mongoose.models[name] || mongoose.model(name, schema as Schema)) as unknown as Model<InferSchemaType<S>>;
}

const seo = {
  title: { type: String, default: "" },
  description: { type: String, default: "" },
  ogTitle: { type: String, default: "" },
  ogDescription: { type: String, default: "" },
  ogImage: { type: String, default: "" },
  noindex: { type: Boolean, default: false },
  /** Phrases customers search for; context for AI-written gallery text. */
  keywords: { type: [String], default: [] },
};

export const Category = define(
  "Category",
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      slug: { type: String, required: true, unique: true },
      previousSlugs: { type: [String], default: [], index: true },
      description: { type: String, default: "", trim: true },
      coverImage: { type: String, default: "" },
      parent: { type: Schema.Types.ObjectId, ref: "Category", default: null, index: true },
      published: { type: Boolean, default: false },
      enabled: { type: Boolean, default: true },
      order: { type: Number, default: 0 },
      seo,
      /** What the category answers for the assistant, e.g. "occasion". Empty: a general category. */
      dimension: { type: String, default: "" },
    },
    { timestamps: true },
  ),
);

export const Tag = define(
  "Tag",
  new Schema({
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    dimension: { type: String, default: "" },
    /** The categories this tag is offered under. */
    categories: { type: [{ type: Schema.Types.ObjectId, ref: "Category" }], default: [] },
  }),
);

export const Collection = define(
  "Collection",
  new Schema(
    {
      name: { type: String, default: "", trim: true },
      token: { type: String, required: true, unique: true },
      customerRef: { type: String, default: "", trim: true }, // private, never sent to the public page
      imageIds: { type: [{ type: Schema.Types.ObjectId, ref: "Image" }], default: [] },
      coverId: { type: Schema.Types.ObjectId, default: null },
      // Optional fields added for editable collections; older documents simply lack them.
      description: { type: String, default: "", trim: true },
      shareTitle: { type: String, default: "", trim: true },
      shareDescription: { type: String, default: "", trim: true },
      shareMessage: { type: String, default: "" },
      /** "lookbook" is made by staff; "share" is created when a visitor shares a selection; "personal" belongs to a customer. */
      kind: { type: String, enum: ["lookbook", "share", "personal"], default: "lookbook" },
      /** Personal Lookbooks: owned by a signed-in email, or by a guest who holds a secret (stored hashed). */
      ownerId: { type: String, default: undefined, lowercase: true, trim: true, index: true, sparse: true },
      ownerKeyHash: { type: String, default: undefined, select: false },
      /** A personal Lookbook is private until its owner turns sharing on; the token never changes. */
      shareEnabled: { type: Boolean, default: false },
      /** Marks a Lookbook imported from a browser, so merging twice never duplicates it. */
      importKey: { type: String, default: undefined },
      selectionKey: { type: String, index: true, sparse: true },
      active: { type: Boolean, default: true },
      expiresAt: { type: Date, default: null },
      views: { type: Number, default: 0 },
      lastSharedAt: { type: Date, default: null },
    },
    { timestamps: true },
  ),
);

export const ENQUIRY_STATUSES = ["new", "contacted", "confirmed", "completed", "cancelled"] as const;

export const Enquiry = define(
  "Enquiry",
  new Schema(
    {
      kind: { type: String, enum: ["booking", "contact"], required: true },
      name: String,
      phone: String,
      service: String, // contact form: the subject
      eventDate: String, // yyyy-mm-dd
      message: String,
      looks: { type: [{ type: Schema.Types.ObjectId, ref: "Image" }], default: [] },
      status: { type: String, enum: ENQUIRY_STATUSES, default: "new", index: true },
      notes: { type: String, default: "" },
      fingerprint: { type: String, index: true },
      slot: { type: String, default: "" },
      /** "assistant" for bookings made in the Beauty Assistant. */
      source: { type: String, default: "" },
      /** The owner's email could not be sent yet; it is retried. */
      emailPending: { type: Boolean, default: false, index: true },
    },
    { timestamps: true },
  ),
);

export const Album = define(
  "Album",
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      slug: { type: String, required: true, unique: true },
      previousSlugs: { type: [String], default: [] },
      description: { type: String, default: "", trim: true },
      coverId: { type: Schema.Types.ObjectId, default: null },
      imageIds: { type: [{ type: Schema.Types.ObjectId, ref: "Image" }], default: [] },
      categories: { type: [{ type: Schema.Types.ObjectId, ref: "Category" }], default: [] },
      tags: { type: [String], default: [] },
      transformationId: { type: Schema.Types.ObjectId, default: null },
      published: { type: Boolean, default: false },
      order: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);

export const Transformation = define(
  "Transformation",
  new Schema(
    {
      title: { type: String, default: "", trim: true },
      beforeId: { type: Schema.Types.ObjectId, ref: "Image", required: true },
      afterId: { type: Schema.Types.ObjectId, ref: "Image", required: true },
      categories: { type: [{ type: Schema.Types.ObjectId, ref: "Category" }], default: [] },
      tags: { type: [String], default: [] },
      /** The owner confirmed permission to publish these photographs. */
      consent: { type: Boolean, default: false },
      published: { type: Boolean, default: false },
      order: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);

/** Confirmed bookings per date and slot. The unique key makes capacity checks atomic. */
export const DayLoad = define(
  "DayLoad",
  new Schema({ key: { type: String, required: true, unique: true }, ids: { type: [String], default: [] } }),
);

/** One document holds everything the owner can edit. */
export const Setting = define(
  "Setting",
  new Schema({ key: { type: String, unique: true }, data: { type: Schema.Types.Mixed } }, { timestamps: true, minimize: false }),
);

/** What a bulk edit changed on each photograph, so it can be undone for 30 days. */
export const BulkChange = define(
  "BulkChange",
  new Schema(
    {
      email: String,
      count: Number,
      items: { type: [Schema.Types.Mixed], default: [] },
      undone: { type: Boolean, default: false },
      undoneAt: Date,
      createdAt: { type: Date, default: Date.now, expires: 30 * 86400 },
    },
    { minimize: false },
  ),
);

/** Edits and deletions of categories and tags, kept for 30 days so they can be undone and redone. */
export const CatalogChange = define(
  "CatalogChange",
  new Schema(
    {
      kind: String,
      action: String,
      targetId: String,
      label: String,
      before: Schema.Types.Mixed,
      after: Schema.Types.Mixed,
      data: Schema.Types.Mixed,
      undone: { type: Boolean, default: false },
      undoneAt: Date,
      createdAt: { type: Date, default: Date.now, expires: 30 * 86400 },
    },
    { minimize: false },
  ),
);

/** Daily counters only: no visitor identifiers are stored. */
const statSchema = new Schema({
  type: { type: String },
  ref: { type: String, default: "" },
  day: String,
  count: { type: Number, default: 0 },
});
statSchema.index({ type: 1, ref: 1, day: 1 }, { unique: true });
export const Stat = define("Stat", statSchema);

export const Activity = define(
  "Activity",
  new Schema({ email: String, action: String, at: { type: Date, default: Date.now, expires: 90 * 86400 } }),
);
