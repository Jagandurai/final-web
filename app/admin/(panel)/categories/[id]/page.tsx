"use client";

import { useParams } from "next/navigation";
import CategoryForm from "@/src/components/admin/forms/CategoryForm";

export default function Page() {
  return <CategoryForm id={String(useParams().id)} />;
}
