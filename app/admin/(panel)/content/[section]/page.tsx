import { notFound } from "next/navigation";
import ContentForm from "@/src/components/admin/forms/ContentForm";
import { CONTENT_FORMS, type ContentFormKey } from "@/src/content/contentForms";

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!Object.hasOwn(CONTENT_FORMS, section)) notFound();
  return <ContentForm key={section} form={section as ContentFormKey} />;
}
