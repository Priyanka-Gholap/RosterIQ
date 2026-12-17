import type { Metadata } from "next";
import { LeavesHub } from "@/features/leaves/components/leaves-hub";

export const metadata: Metadata = { title: "Leaves & Availability" };

export default function LeavesPage() {
  return <LeavesHub />;
}
