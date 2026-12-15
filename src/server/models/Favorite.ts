import mongoose, { type InferSchemaType, type Model } from "mongoose";
import { toJSONOptions } from "./transform";

const favoriteSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, lowercase: true, index: true },
    imageId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Image", index: true },
  },
  { timestamps: true },
);

favoriteSchema.index({ userId: 1, imageId: 1 }, { unique: true });
favoriteSchema.set("toJSON", toJSONOptions);

export type FavoriteDoc = InferSchemaType<typeof favoriteSchema>;

export const Favorite =
  (mongoose.models.Favorite as Model<FavoriteDoc>) || mongoose.model("Favorite", favoriteSchema);
