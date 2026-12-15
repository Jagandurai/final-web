import type { Metadata } from "next";
import LookbookView from "./LookbookView";

export const metadata: Metadata = {
  title: "My lookbook | Lovely Looks",
  description: "Your saved looks.",
  robots: { index: false, follow: false },
};

export default function LookbookPage() {
  return <LookbookView />;
}
