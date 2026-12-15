"use client";

import { useParams } from "next/navigation";
import AlbumForm from "@/src/components/admin/forms/AlbumForm";

export default function Page() {
  return <AlbumForm id={String(useParams().id)} />;
}
