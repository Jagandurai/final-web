import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { policies } from "@/src/content/policies";
import { SITE_URL } from "@/src/lib/shared";
import { appEnv } from "@/src/server/env";
import { getSettings } from "@/src/server/services/settings.service";

type Slug = keyof typeof policies;

export const policyMetadata = async (slug: Slug): Promise<Metadata> => {
  const policy = (await getSettings()).policies[slug];
  return {
    title: `${policy.title} | Lovely Looks`,
    description: `${policy.title} of Lovely Looks Beauty Salon, Sholinghur.`,
    alternates: { canonical: `${SITE_URL}/${slug}` },
    ...(!policy.approved && { robots: { index: false, follow: false } }),
  };
};

export default async function PolicyPage({ slug }: { slug: Slug }) {
  const policy = (await getSettings()).policies[slug];
  if (!policy.approved && appEnv() === "production") notFound();
  return (
    <article className="mx-auto max-w-3xl px-6 py-14 text-black">
      {!policy.approved && (
        <p className="mb-6 rounded border border-orange-400 bg-orange-50 p-3 font-semibold">
          DRAFT for review. Not published on the live site.
        </p>
      )}
      <h1 className="mb-8 text-3xl font-bold">{policy.title}</h1>
      {policy.sections.map((section) => (
        <section key={section.heading} className="mb-6">
          <h2 className="mb-2 text-lg font-bold">{section.heading}</h2>
          <p className="leading-7">{section.body}</p>
        </section>
      ))}
    </article>
  );
}
