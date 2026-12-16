import { MongoClient, ObjectId } from "mongodb";

export const fakeEnv = {
  // Set explicitly (even when empty) so nothing is picked up from .env.local.
  APP_ENV: "test",
  EMAIL_TEST_RECIPIENT: "",
  SESSION_SECRET: "e2e-only-secret-e2e-only-secret-123456",
  CLOUDINARY_CLOUD_NAME: "e2e-fake",
  CLOUDINARY_API_KEY: "000000",
  CLOUDINARY_API_SECRET: "fake",
  RESEND_API_KEY: "re_fake",
  GROQ_API_KEY: "",
  GROQ_MODEL: "",
  GROQ_VISION_MODEL: "",
};

export const ADMIN = "admin@example.com";

const TYPES = ["makeup", "hairstyle", "other"];

/** 36 images, newest first; image URLs are public demo/gallery pictures. */
export async function seed(uri, urls = []) {
  const client = await MongoClient.connect(uri);
  const db = client.db();
  await db.dropDatabase();
  const images = Array.from({ length: 36 }, (_, i) => ({
    _id: new ObjectId(i.toString(16).padStart(24, "0")),
    image_url: urls[i] ?? `https://res.cloudinary.com/demo/image/upload/v1/gallery/e2e${i}.jpg`,
    public_id: `gallery/e2e${i}`,
    type: TYPES[i % 3],
    uploaded_by: "",
    description: "",
    tags: [],
    isPinned: false,
    pinnedAt: null,
    createdAt: new Date(Date.UTC(2026, 0, 36 - i)),
    updatedAt: new Date(Date.UTC(2026, 0, 36 - i)),
    __v: 0,
  }));
  const categories = [["makeup", "Makeup"], ["hairstyle", "Hairstyle"]].map(([slug, name], order) => ({
    _id: new ObjectId(), name, slug, order, parent: null, published: true, enabled: true, previousSlugs: [], description: "", coverImage: "",
  }));
  await db.collection("categories").insertMany(categories);
  for (const image of images) {
    const category = categories.find((c) => c.slug === image.type);
    if (category) image.categories = [category._id];
  }
  await db.collection("images").insertMany(images);
  await db.collection("allowedusers").insertOne({ email: ADMIN, name: "", role: "admin", isActive: true });
  await db.collection("favorites").createIndex({ userId: 1, imageId: 1 }, { unique: true });
  await client.close();
}
