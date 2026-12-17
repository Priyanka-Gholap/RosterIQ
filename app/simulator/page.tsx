import type { Metadata } from "next";
import { SimulatorWorkspace } from "@/features/simulator/components/simulator-workspace";

export const metadata: Metadata = { title: "What-if Simulator" };

export default function SimulatorPage() {
  return <SimulatorWorkspace />;
}
