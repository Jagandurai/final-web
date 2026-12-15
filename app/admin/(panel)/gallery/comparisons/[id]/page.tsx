"use client";

import { useParams } from "next/navigation";
import ComparisonForm from "@/src/components/admin/forms/ComparisonForm";

export default function Page() {
  return <ComparisonForm id={String(useParams().id)} />;
}
