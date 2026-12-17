"use client";

import { CalendarCheck, Coins } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CompOffManagementPanel } from "@/features/leaves/components/comp-off-management-panel";
import { LeaveManagementPanel } from "@/features/leaves/components/leave-management-panel";

export function LeavesHub() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Leave &amp; Comp-Off Management
        </h2>
        <p className="text-sm text-muted-foreground">
          Review employee absences and earned comp-off credits with date, overlap,
          and approval checks.
        </p>
      </div>
      <Tabs defaultValue="leaves" className="space-y-4">
        <TabsList>
          <TabsTrigger value="leaves"><CalendarCheck className="mr-1.5 h-4 w-4" />Leave requests</TabsTrigger>
          <TabsTrigger value="comp-offs"><Coins className="mr-1.5 h-4 w-4" />Comp-Off credits</TabsTrigger>
        </TabsList>
        <TabsContent value="leaves"><LeaveManagementPanel /></TabsContent>
        <TabsContent value="comp-offs"><CompOffManagementPanel /></TabsContent>
      </Tabs>
    </div>
  );
}
