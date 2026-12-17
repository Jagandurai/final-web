import { connectDB } from "@/src/server/db/mongodb";
import { CatalogChange } from "@/src/server/models";

export type CatalogEntry = {
  kind: "category" | "tag";
  action: "update" | "delete";
  targetId: string;
  label: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  data?: Record<string, unknown>;
};

/** Records a change so it can be undone. A new change ends the redo list, as in any editor. */
export async function logCatalogChange(entry: CatalogEntry) {
  try {
    await connectDB();
    await CatalogChange.deleteMany({ undone: true });
    await CatalogChange.create(entry);
  } catch (error) {
    // The change itself already succeeded; failing to record it must not turn it into an error.
    console.error("Could not record the change for undo:", error);
  }
}
