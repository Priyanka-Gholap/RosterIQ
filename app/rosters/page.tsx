import { Suspense } from "react";
import type { Metadata } from "next";
import { LoadingStateCard } from "@/components/shared/management-feedback";
import { RostersWorkspace } from "@/features/rosters/components/rosters-workspace";

export const metadata: Metadata = { title: "Monthly Rosters" };

export default function RostersPage() {
  return (
    <Suspense fallback={<LoadingStateCard label="Loading roster workspace..." />}>
      <RostersWorkspace />
    </Suspense>
  );
}
