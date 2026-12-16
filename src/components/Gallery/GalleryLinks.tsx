import Link from "next/link";
import { publicCategories } from "@/src/server/services/category.service";

/** Plain links to published categories that have photographs, for visitors and search engines. */
export default async function GalleryLinks({ parent, title = "Explore our looks across Tamil Nadu" }: { parent?: string; title?: string }) {
  const all = await publicCategories(false).catch(() => []);
  const shown = all.filter((c) => !c.seo.noindex && (parent ? c.parent === parent : true));
  if (!shown.length) return null;
  const chip = "inline-block rounded-full border border-[#e3c6ec] bg-white px-4 py-2 text-sm font-semibold text-[#6d227f] hover:bg-[#f8eefb]";
  return (
    <nav aria-label="Gallery categories" className="mx-auto max-w-5xl px-4 py-8 text-center">
      <h2 className="mb-4 text-lg font-bold text-[#4f235d]">{title}</h2>
      <ul className="flex flex-wrap justify-center gap-2">
        {shown.map((c) => (
          <li key={c.id}>
            <Link href={`/gallery/${c.slug}`} className={chip}>Explore {c.name.replace(/ looks?$/i, "")} Looks</Link>
          </li>
        ))}
        {!parent && <li><Link href="/contact" className={chip}>Book Your Makeup Appointment</Link></li>}
      </ul>
    </nav>
  );
}
