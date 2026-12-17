"use client";

import * as React from "react";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyStateBlock } from "@/components/shared/management-feedback";
import { formatCoveragePercentage } from "@/lib/coverage";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import {
  conflictSeverityClass,
  RosterMetricCard,
  rosterStatusBadgeClass,
  rosterStatusLabel,
} from "@/features/rosters/components/roster-shared-ui";

interface BrandRosterViewProps {
  snapshot: MonthlyOperationalSnapshot;
  initialBrandId?: string | null;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
  onOpenEmployeeView: (employeeId: string) => void;
}

export function BrandRosterView({
  snapshot,
  initialBrandId,
  onOpenScopeRoster,
  onOpenEmployeeView,
}: BrandRosterViewProps) {
  const [selection, setSelection] = React.useState<{
    initial: string | null | undefined;
    value: string;
  }>({ initial: initialBrandId, value: initialBrandId ?? "" });
  const selectedBrandId =
    selection.initial === initialBrandId ? selection.value : (initialBrandId ?? "");
  const setSelectedBrandId = (value: string) =>
    setSelection({ initial: initialBrandId, value });

  const activeBrand =
    (selectedBrandId
      ? snapshot.brands.find((b) => b.brandId === selectedBrandId)
      : undefined) ??
    (initialBrandId
      ? snapshot.brands.find((b) => b.brandId === initialBrandId)
      : undefined) ??
    snapshot.brands[0];
  const effectiveBrandId = activeBrand?.brandId ?? "";

  if (!activeBrand) {
    return (
      <Card className="border-border bg-white shadow-xs">
        <EmptyStateBlock
          title="No brands configured"
          description="Configure brands and processes to view brand-level monthly rosters."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Building2 className="h-4 w-4 text-cyan-700" />
                Brand-Level Monthly Roster — {snapshot.periodLabel}
              </CardTitle>
              <CardDescription>
                Inspect brand staffing mode (dedicated vs shared), processes, assigned employees, operating calendars, coverage, and unresolved conflicts.
              </CardDescription>
            </div>
            <div className="w-full sm:w-72">
              <Select value={effectiveBrandId} onValueChange={setSelectedBrandId}>
                <SelectTrigger aria-label="Select brand">
                  <SelectValue placeholder="Choose brand" />
                </SelectTrigger>
                <SelectContent>
                  {snapshot.brands.map((brand) => (
                    <SelectItem key={brand.brandId} value={brand.brandId}>
                      {brand.brandName} ({brand.staffingMode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Processes</TableHead>
                  <TableHead>Employees</TableHead>
                  <TableHead>Scheduled / Req</TableHead>
                  <TableHead>Coverage</TableHead>
                  <TableHead>Working Rules</TableHead>
                  <TableHead>Conflicts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snapshot.brands.map((brand) => {
                  const selected = brand.brandId === activeBrand.brandId;
                  return (
                    <TableRow
                      key={brand.brandId}
                      className={selected ? "bg-cyan-50/40" : "cursor-pointer hover:bg-slate-50"}
                      onClick={() => setSelectedBrandId(brand.brandId)}
                    >
                      <TableCell className="font-medium text-slate-900">
                        {brand.brandName}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{brand.staffingMode}</Badge>
                      </TableCell>
                      <TableCell>{brand.processCount}</TableCell>
                      <TableCell>{brand.assignedEmployees.length}</TableCell>
                      <TableCell>
                        {brand.scheduledShifts} / {brand.requiredSlots}
                      </TableCell>
                      <TableCell>
                        {formatCoveragePercentage(brand.coveragePercentage)}
                      </TableCell>
                      <TableCell>
                        {brand.missingRuleScopeCount > 0 ? (
                          <span className="text-xs font-medium text-red-700">
                            {brand.missingRuleScopeCount} missing rule(s)
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-700">Configured</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {brand.criticalConflicts > 0 ? (
                          <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                            {brand.criticalConflicts} crit
                          </Badge>
                        ) : (
                          <span className="text-xs text-emerald-700">Clear</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <RosterMetricCard
          label="Staffing Mode"
          value={activeBrand.staffingMode}
          sublabel={activeBrand.timezones.join(", ")}
          icon={<Building2 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Assigned Employees"
          value={activeBrand.assignedEmployees.length}
          sublabel={`${activeBrand.processCount} process(es)`}
          icon={<Users className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Scheduled / Required"
          value={`${activeBrand.scheduledShifts} / ${activeBrand.requiredSlots}`}
          sublabel={`${activeBrand.uncoveredSlots} uncovered`}
          icon={<Clock3 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Brand Coverage"
          value={formatCoveragePercentage(activeBrand.coveragePercentage)}
          sublabel={`${activeBrand.operatingDays} operating scope-days`}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Unresolved Conflicts"
          value={`${activeBrand.criticalConflicts} crit / ${activeBrand.warningConflicts} warn`}
          icon={<AlertTriangle className="h-4 w-4" />}
          critical={activeBrand.criticalConflicts > 0}
        />
      </div>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">
            {activeBrand.brandName} — Processes &amp; Operating Calendars
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Process</TableHead>
                  <TableHead>Operating Calendar</TableHead>
                  <TableHead>Required / Scheduled</TableHead>
                  <TableHead>Coverage</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Conflicts</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeBrand.processes.map((proc) => {
                  const rule = proc.workingRules[0];
                  const openDays = rule
                    ? rule.operatingDays
                        .filter((d) => d.isOperating)
                        .map((d) => d.dayOfWeek.slice(0, 3))
                        .join(", ")
                    : null;
                  return (
                    <TableRow key={proc.brandProcessId}>
                      <TableCell>
                        <div className="font-medium text-slate-900">{proc.processName}</div>
                        <div className="text-xs text-muted-foreground">
                          Headcount: {proc.minHeadcount}–{proc.maxHeadcount ?? "∞"} · {proc.timezone}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {rule ? (
                          <div>
                            <div className="font-medium text-slate-800">
                              {rule.workStartTime}–{rule.workEndTime} ({rule.dailyWorkingHours}h)
                            </div>
                            <div className="text-muted-foreground">
                              {openDays || "No operating days"} · Min staff {rule.minStaffing}
                            </div>
                          </div>
                        ) : (
                          <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                            Missing Working Rule
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {proc.scheduledShifts} / {proc.requiredSlots}
                      </TableCell>
                      <TableCell>
                        {formatCoveragePercentage(proc.coveragePercentage)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={rosterStatusBadgeClass(proc.rosterStatus)}>
                          {rosterStatusLabel(proc.rosterStatus)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {proc.criticalConflicts > 0 ? (
                          <span className="text-xs font-medium text-red-700">
                            {proc.criticalConflicts} critical
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-700">Clear</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenScopeRoster(proc.brandProcessId, proc.rosterId)}
                        >
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Assigned Employees</CardTitle>
          </CardHeader>
          <CardContent>
            {activeBrand.assignedEmployees.length === 0 ? (
              <EmptyStateBlock
                title="No assigned employees"
                description="Assign employees to this brand's processes."
              />
            ) : (
              <div className="space-y-2">
                {activeBrand.assignedEmployees.map((emp) => (
                  <div
                    key={emp.employeeId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {emp.employeeName}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          ({emp.employeeCode})
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {emp.podName ?? "No pod"} · Brand allocation: {emp.totalBrandAllocationPercentage}%
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {emp.processes.map((p) => (
                          <Badge key={p.brandProcessId} variant="secondary" className="text-[11px]">
                            {p.processName}: {p.allocationPercentage}% ({p.role})
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenEmployeeView(emp.employeeId)}
                    >
                      <CalendarDays className="mr-1 h-3.5 w-3.5" />
                      Schedule
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Unresolved Brand Conflicts</CardTitle>
          </CardHeader>
          <CardContent>
            {activeBrand.unresolvedConflicts.length === 0 ? (
              <EmptyStateBlock
                title="No unresolved conflicts"
                description="All processes for this brand are conflict-free."
              />
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {activeBrand.unresolvedConflicts.slice(0, 25).map((c) => (
                  <div key={c.key} className="rounded-lg border border-border p-2.5">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className={conflictSeverityClass(c.severity)}>
                        {c.severity}
                      </Badge>
                      <span className="text-xs font-medium text-slate-800">{c.processName}</span>
                      {c.date && <span className="text-xs text-muted-foreground">{c.date}</span>}
                    </div>
                    <p className="text-xs text-slate-700">{c.message}</p>
                  </div>
                ))}
                {activeBrand.unresolvedConflicts.length > 25 && (
                  <p className="text-xs text-muted-foreground">
                    Showing 25 of {activeBrand.unresolvedConflicts.length} findings. Use Conflict Center to group by root cause.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
