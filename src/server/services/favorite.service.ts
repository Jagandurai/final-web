import { connectDB } from "@/src/server/db/mongodb";
import { ApiError } from "@/src/server/http/errors";
import { Favorite } from "@/src/server/models/Favorite";
import { assertImageId, getImage } from "./gallery.service";

export async function listFavoriteIds(userId: string) {
  await connectDB();
  const favorites = await Favorite.find({ userId }).select("imageId createdAt").lean();
  return favorites.map((favorite) => favorite.imageId);
}

export async function addFavorite(userId: string, imageId: string) {
  await getImage(imageId);
  try {
    await Favorite.create({ userId, imageId });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new ApiError(409, "Image already in favourites");
    }
    throw error;
  }
}

export async function removeFavorite(userId: string, imageId: string) {
  assertImageId(imageId);
  await connectDB();
  const removed = await Favorite.findOneAndDelete({ userId, imageId });
  if (!removed) throw new ApiError(404, "Favourite not found");
}
