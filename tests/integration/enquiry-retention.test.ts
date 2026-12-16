import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connectDB } from "@/src/server/db/mongodb";
import { Enquiry } from "@/src/server/models";
import { listEnquiries } from "@/src/server/services/enquiry.service";

let server: MongoMemoryServer;
beforeAll(async () => {
  server = await MongoMemoryServer.create();
  process.env.MONGO_URI = server.getUri("retention");
  await connectDB();
});
afterAll(async () => {
  await mongoose.disconnect();
  await server.stop();
});

it("deletes enquiries older than three months, keeping recent ones and later appointments", async () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
  const day = (n: number) => daysAgo(n).toISOString().slice(0, 10);
  const add = (name: string, age: number, eventDate = "") =>
    Enquiry.collection.insertOne({ kind: "contact", name, eventDate, status: "new", createdAt: daysAgo(age) });
  await add("old message", 120);
  await add("old booking", 120, day(100));
  await add("old but upcoming", 120, day(-20));
  await add("recent", 60);
  const { items } = await listEnquiries(new URLSearchParams());
  expect(items.map((e) => e.name).sort()).toEqual(["old but upcoming", "recent"]);
});
