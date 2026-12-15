/** Same JSON shape as the original API: `id` instead of `_id`, no `__v`. */
export const toJSONOptions = {
  versionKey: false,
  transform: (_: unknown, ret: object) => {
    const doc = ret as { _id?: { toString(): string }; id?: string };
    doc.id = doc._id!.toString();
    delete doc._id;
    return doc;
  },
};
