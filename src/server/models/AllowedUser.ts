import mongoose, { type InferSchemaType, type Model } from "mongoose";
import { toJSONOptions } from "./transform";

const allowedUserSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/, "Please provide a valid email"],
    },
    name: { type: String, default: "", trim: true },
    role: { type: String, enum: ["editor", "admin"], default: "editor" },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

allowedUserSchema.set("toJSON", toJSONOptions);

export type AllowedUserDoc = InferSchemaType<typeof allowedUserSchema>;

export const AllowedUser =
  (mongoose.models.AllowedUser as Model<AllowedUserDoc>) ||
  mongoose.model("AllowedUser", allowedUserSchema);
