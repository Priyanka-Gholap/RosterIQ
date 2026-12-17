import type { Metadata } from "next";
import { PodsWorkspace } from "@/features/pods/components/pods-workspace";

export const metadata: Metadata = { title: "Pods" };

export default function PodsPage() {
  return <PodsWorkspace />;
}
