import { Suspense } from "react";
import type { Metadata } from "next";
import { LoadingStateCard } from "@/components/shared/management-feedback";
import { ConflictCenterWorkspace } from "@/features/conflicts/components/conflict-center-workspace";

export const metadata: Metadata = { title: "Conflict Center" };

export default function ConflictsPage() {
  return (
    <Suspense fallback={<LoadingStateCard label="Loading Conflict Center..." />}>
      <ConflictCenterWorkspace />
    </Suspense>
  );
}
