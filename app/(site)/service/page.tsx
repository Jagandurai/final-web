import Hero from "@/src/components/Service/Hero";
import Customized from "@/src/components/Service/Customized";
import Switching from "@/src/components/Service/Switching";
import Content from "@/src/components/Service/ContentSection";
import ExpandingGallery from "@/src/components/Service/ExpandingGallery";
import Booknow from "@/src/components/Service/booknow";
import { getSettings } from "@/src/server/services/settings.service";
import JsonLd from "@/src/components/JsonLd";
import { pageMetadata } from "@/src/server/services/seo";

export const generateMetadata = () => pageMetadata("service");

export default async function ServicePage() {
  const { business, content } = await getSettings();
  return (
    <main>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": content.services.map((service) => ({
            "@type": "Service",
            name: service.title,
            description: service.description,
            provider: { "@type": "BeautySalon", name: business.name },
          })),
        }}
      />
      <Hero />
      <Customized />
      <Switching />
      <ExpandingGallery /> 
      <Booknow />
      <Content />
    </main>
  );
}