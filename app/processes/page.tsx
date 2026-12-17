import type { Metadata } from "next";
import { ProcessesWorkspace } from "@/features/processes/components/processes-workspace";

export const metadata: Metadata = { title: "Processes" };

export default function ProcessesPage() {
  return <ProcessesWorkspace />;
}
