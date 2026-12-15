import { Collection } from "@/src/server/models";

export const activeCollections = () =>
  Collection.countDocuments({
    kind: "lookbook",
    active: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  });
