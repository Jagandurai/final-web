import PolicyPage, { policyMetadata } from "@/src/components/PolicyPage";

export const generateMetadata = () => policyMetadata("cancellation");

export default function Page() {
  return <PolicyPage slug="cancellation" />;
}
