import mongoose, { type InferSchemaType, type Model } from "mongoose";
import { toJSONOptions } from "./transform";

/** Legacy single type, kept for existing records and URLs. Categories are the source of truth. */
export const IMAGE_TYPES = ["makeup", "hairstyle", "nails", "facial", "bridal", "other"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

const imageSchema = new mongoose.Schema(
  {
    image_url: { type: String, required: true, trim: true, index: true },
    public_id: { type: String, required: true, unique: true, trim: true, index: true },
    type: { type: String, required: true, enum: IMAGE_TYPES, default: "other", index: true },
    uploaded_by: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    tags: { type: [String], default: [] }, // tag slugs
    isPinned: { type: Boolean, default: false, index: true },
    pinnedAt: { type: Date, default: null, index: true },
    // Added for the admin panel. Older records lack them, which reads as published, not deleted.
    title: { type: String, default: "", trim: true },
    alt: { type: String, default: "", trim: true },
    categories: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }], default: undefined },
    published: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    order: { type: Number },
    hash: { type: String },
    deletedAt: { type: Date, default: null },
    /** Uploaded only for a before/after comparison: never listed in the gallery. */
    /** Last vision-model answer, kept so an unchanged photograph is never analysed twice. */
    aiSuggestion: { type: Object, default: undefined, select: false },
    comparisonOnly: { type: Boolean, default: false },
  },
  { timestamps: true },
);

imageSchema.index({ type: 1, isPinned: -1, pinnedAt: -1, createdAt: -1 });
imageSchema.index({ isPinned: -1, pinnedAt: -1, createdAt: -1 });
imageSchema.index({ categories: 1, deletedAt: 1 });
imageSchema.index({ tags: 1 });
imageSchema.index({ hash: 1 }, { sparse: true });
imageSchema.set("toJSON", toJSONOptions);

export type ImageDoc = InferSchemaType<typeof imageSchema>;

export const Image =
  (mongoose.models.Image as Model<ImageDoc>) || mongoose.model("Image", imageSchema);
