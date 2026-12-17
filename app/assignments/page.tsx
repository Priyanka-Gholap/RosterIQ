import type { Metadata } from "next";
import { AssignmentsWorkspace } from "@/features/assignments/components/assignments-workspace";

export const metadata: Metadata = { title: "Assignments" };

export default function AssignmentsPage() {
  return <AssignmentsWorkspace />;
}
