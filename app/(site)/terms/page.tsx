import PolicyPage, { policyMetadata } from "@/src/components/PolicyPage";

export const generateMetadata = () => policyMetadata("terms");

export default function Page() {
  return <PolicyPage slug="terms" />;
}
