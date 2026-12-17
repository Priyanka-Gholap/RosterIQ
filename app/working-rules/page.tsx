import type { Metadata } from "next";
import { WorkingRulesHub } from "@/features/working-rules/components/working-rules-hub";

export const metadata: Metadata = { title: "Working Rules" };

export default function WorkingRulesPage() {
  return <WorkingRulesHub />;
}
