"use client";

import { CalendarClock, CalendarRange } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HolidaysPanel } from "@/features/working-rules/components/holidays-panel";
import { WorkingRulesPanel } from "@/features/working-rules/components/working-rules-panel";

export function WorkingRulesHub() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Working Rules &amp; Holidays
        </h2>
        <p className="text-sm text-muted-foreground">
          Configure business operating calendars per Brand + Process separately from
          individual employee availability, and manage company or scoped holidays.
        </p>
      </div>

      <Tabs defaultValue="rules" className="space-y-4">
        <TabsList>
          <TabsTrigger value="rules">
            <CalendarClock className="mr-1.5 h-4 w-4" />
            Working Rules
          </TabsTrigger>
          <TabsTrigger value="holidays">
            <CalendarRange className="mr-1.5 h-4 w-4" />
            Holidays
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rules">
          <WorkingRulesPanel />
        </TabsContent>

        <TabsContent value="holidays">
          <HolidaysPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
