import type { Metadata } from "next";
import { WeeklyOffPatternsPanel } from "@/features/weekly-offs/components/weekly-off-patterns-panel";

export const metadata: Metadata = { title: "Employee Weekly Offs" };

export default function WeeklyOffsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Employee Weekly-Off Patterns
        </h2>
        <p className="text-sm text-muted-foreground">
          Set fixed, alternate, or rotational rest days for each employee. These
          patterns are separate from brand and process operating calendars.
        </p>
      </div>
      <WeeklyOffPatternsPanel />
    </div>
  );
}
