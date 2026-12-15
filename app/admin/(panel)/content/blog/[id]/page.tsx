import { notFound } from "next/navigation";
import BlogEditor from "@/src/components/admin/blog/BlogEditor";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  return <BlogEditor id={id} />;
}
