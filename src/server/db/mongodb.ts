import mongoose from "mongoose";
import { assertSafeDatabase, requireEnv } from "@/src/server/env";

type Cache = { promise: Promise<typeof mongoose> | null };

// Cached on globalThis so dev hot reloads and warm serverless instances reuse one pool.
const globalForDb = globalThis as typeof globalThis & { __mongoose?: Cache };
const cache: Cache = (globalForDb.__mongoose ??= { promise: null });

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!cache.promise) {
    const uri = requireEnv("MONGO_URI");
    assertSafeDatabase(uri);
    cache.promise = mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  }
  try {
    return await cache.promise;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}
