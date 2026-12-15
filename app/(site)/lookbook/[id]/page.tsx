import type { Metadata } from "next";
import LookbookDetail from "./LookbookDetail";

export const metadata: Metadata = {
  title: "Lookbook | Lovely Looks",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <LookbookDetail id={(await params).id} />;
}
