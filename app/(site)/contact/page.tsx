import Hero from "@/src/components/Contact/Hero";
import ContactForm from "@/src/components/Contact/ContactForm";
import FAQ from "@/src/components/Contact/FAQ";
import Map from "@/src/components/Contact/Map";
import JsonLd from "@/src/components/JsonLd";
import { businessJsonLd, pageMetadata } from "@/src/server/services/seo";

export const generateMetadata = () => pageMetadata("contact");

export default async function ContactPage() {
  return (
    <main>
      <JsonLd data={await businessJsonLd()} />
      <Hero />
      <ContactForm />
      <FAQ />
      <Map />
    </main>
  );
}