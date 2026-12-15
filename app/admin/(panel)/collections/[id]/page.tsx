"use client";

import { useParams } from "next/navigation";
import CollectionForm from "@/src/components/admin/forms/CollectionForm";

export default function Page() {
  return <CollectionForm id={String(useParams().id)} />;
}
