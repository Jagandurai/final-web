import { connectDB } from "@/src/server/db/mongodb";
import { AllowedUser } from "@/src/server/models/AllowedUser";

export const normalizeEmail = (email: unknown) => String(email ?? "").trim().toLowerCase();

export async function findActiveUser(email: string) {
  await connectDB();
  return AllowedUser.findOne({ email, isActive: true }).lean();
}
