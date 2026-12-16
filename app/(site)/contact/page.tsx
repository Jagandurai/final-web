import Hero from "@/src/components/Contact/Hero";
import ContactForm from "@/src/components/Contact/ContactForm";
import FAQ from "@/src/components/Contact/FAQ";
import Map from "@/src/components/Contact/Map";
import JsonLd from "@/src/components/JsonLd";
import { breadcrumbJsonLd, businessJsonLd, pageMetadata } from "@/src/server/services/seo";
import { getSettings } from "@/src/server/services/settings.service";
import { googleLinks } from "@/src/lib/google";
import Link from "next/link";

export const generateMetadata = () => pageMetadata("contact");

export default async function ContactPage() {
  const { business } = await getSettings();
  return (
    <main>
      <JsonLd data={await businessJsonLd()} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Contact", path: "/contact" }])} />
      <Hero />
      <ContactForm />
      <FAQ />
      <p className="px-4 pt-4 text-center">
        <Link href="/gallery" className="text-sm font-semibold text-[#7b1fa2] underline">View our makeup and hairstyle gallery</Link>
      </p>
      <Map links={googleLinks(business)} />
    </main>
  );
}