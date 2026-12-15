import PolicyPage, { policyMetadata } from "@/src/components/PolicyPage";

export const generateMetadata = () => policyMetadata("privacy");

export default function Page() {
  return <PolicyPage slug="privacy" />;
}
