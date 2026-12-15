import NotFound from "next/dist/client/components/builtin/not-found";
import SiteChrome from "@/src/components/SiteChrome";

export default function SiteNotFound() {
  return (
    <SiteChrome>
      <NotFound />
    </SiteChrome>
  );
}
