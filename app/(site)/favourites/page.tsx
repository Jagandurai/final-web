import type { Metadata } from "next";
import FavouritesView from "./FavouritesView";

export const metadata: Metadata = {
  title: "My favourites | Lovely Looks",
  description: "Looks you liked.",
  robots: { index: false, follow: false },
};

export default function FavouritesPage() {
  return <FavouritesView />;
}
