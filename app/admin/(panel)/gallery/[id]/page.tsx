"use client";

import { useParams } from "next/navigation";
import ImageForm from "@/src/components/admin/forms/ImageForm";

export default function Page() {
  return <ImageForm id={String(useParams().id)} />;
}
