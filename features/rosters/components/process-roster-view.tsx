"use client";

import * as React from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  GitBranch,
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
} from "@/features/rosters/components/roster-shared-ui";

interface ProcessRosterViewProps {
  snapshot: MonthlyOperationalSnapshot;
  initialProcessId?: string | null;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
  onOpenEmployeeView: (employeeId: string) => void;
}

export function ProcessRosterView({
  snapshot,
  initialProcessId,
  onOpenScopeRoster,
  onOpenEmployeeView,
}: ProcessRosterViewProps) {
  const [selection, setSelection] = React.useState<{
    initial: string | null | undefined;
    value: string;
  }>({ initial: initialProcessId, value: initialProcessId ?? "" });
  const selectedProcessId =
    selection.initial === initialProcessId ? selection.value : (initialProcessId ?? "");
  const setSelectedProcessId = (value: string) =>
    setSelection({ initial: initialProcessId, value });

  const activeProcess =
    (selectedProcessId
      ? snapshot.processes.find((p) => p.processId === selectedProcessId)
      : undefined) ??
    (initialProcessId
      ? snapshot.processes.find((p) => p.processId === initialProcessId)
      : undefined) ??
    snapshot.processes[0];
  const effectiveProcessId = activeProcess?.processId ?? "";

  if (!activeProcess) {
    return (
      <Card className="border-border bg-white shadow-xs">
        <EmptyStateBlock
          title="No processes configured"
          description="Configure processes and Brand–Process links to inspect process-level coverage."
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
                <GitBranch className="h-4 w-4 text-cyan-700" />
                Process-Level Monthly View — {snapshot.periodLabel}
              </CardTitle>
              <CardDescription>
                Inspect assigned employees, Working Rules, operating days and hours, minimum staffing, daily shift coverage, uncovered days, and capacity conflicts.
              </CardDescription>
            </div>
            <div className="w-full sm:w-72">
              <Select value={effectiveProcessId} onValueChange={setSelectedProcessId}>
                <SelectTrigger aria-label="Select process">
                  <SelectValue placeholder="Choose process" />
                </SelectTrigger>
                <SelectContent>
                  {snapshot.processes.map((proc) => (
                    <SelectItem key={proc.processId} value={proc.processId}>
                      {proc.processName} ({proc.brandCount} brands)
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
                  <TableHead>Process</TableHead>
                  <TableHead>Brands</TableHead>
                  <TableHead>Employees</TableHead>
                  <TableHead>Scheduled / Req</TableHead>
                  <TableHead>Uncovered Days</TableHead>
                  <TableHead>Coverage</TableHead>
                  <TableHead>Missing Rules</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snapshot.processes.map((proc) => {
                  const selected = proc.processId === activeProcess.processId;
                  return (
                    <TableRow
                      key={proc.processId}
                      className={selected ? "bg-cyan-50/40" : "cursor-pointer hover:bg-slate-50"}
                      onClick={() => setSelectedProcessId(proc.processId)}
                    >
                      <TableCell className="font-medium text-slate-900">
                        {proc.processName}
                      </TableCell>
                      <TableCell>{proc.brandCount}</TableCell>
                      <TableCell>{proc.assignedEmployees.length}</TableCell>
                      <TableCell>
                        {proc.scheduledShifts} / {proc.requiredSlots}
                      </TableCell>
                      <TableCell>
                        {proc.uncoveredOperatingDays.length > 0 ? (
                          <span className="font-medium text-red-700">
                            {proc.uncoveredOperatingDays.length}
                          </span>
                        ) : (
                          "0"
                        )}
                      </TableCell>
                      <TableCell>{formatCoveragePercentage(proc.coveragePercentage)}</TableCell>
                      <TableCell>
                        {proc.missingRuleScopeCount > 0 ? (
                          <span className="text-xs font-medium text-red-700">
                            {proc.missingRuleScopeCount} scope(s)
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-700">None</span>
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
          label="Brand Lines"
          value={activeProcess.brandCount}
          sublabel={`${activeProcess.missingRuleScopeCount} missing working rule(s)`}
          icon={<GitBranch className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Assigned Employees"
          value={activeProcess.assignedEmployees.length}
          icon={<Users className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Scheduled / Required"
          value={`${activeProcess.scheduledShifts} / ${activeProcess.requiredSlots}`}
          icon={<Clock3 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Process Coverage"
          value={formatCoveragePercentage(activeProcess.coveragePercentage)}
          sublabel={`${activeProcess.uncoveredOperatingDays.length} uncovered operating day(s)`}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Conflicts"
          value={`${activeProcess.criticalConflicts} crit / ${activeProcess.warningConflicts} warn`}
          icon={<AlertTriangle className="h-4 w-4" />}
          critical={activeProcess.criticalConflicts > 0}
        />
      </div>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">
            {activeProcess.processName} — Working Rules &amp; Brand Requirements
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead>Staffing Mode</TableHead>
                  <TableHead>Working Rule &amp; Hours</TableHead>
                  <TableHead>Min Staffing</TableHead>
                  <TableHead>Scheduled / Req</TableHead>
                  <TableHead>Coverage</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeProcess.brandScopes.map((sc) => {
                  const rule = sc.workingRules[0];
                  return (
                    <TableRow key={sc.brandProcessId}>
                      <TableCell className="font-medium text-slate-900">
                        {sc.brandName}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{sc.staffingMode}</Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {rule ? (
                          <div>
                            <div className="font-medium text-slate-800">
                              {rule.workStartTime}–{rule.workEndTime} ({rule.dailyWorkingHours}h) · {sc.timezone}
                            </div>
                            <div className="text-muted-foreground">
                              {rule.operatingDays
                                .filter((d) => d.isOperating)
                                .map((d) => d.dayOfWeek.slice(0, 3))
                                .join(", ")}
                            </div>
                          </div>
                        ) : (
                          <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                            Missing Working Rule
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>{rule ? rule.minStaffing : `Headcount ${sc.minHeadcount}`}</TableCell>
                      <TableCell>
                        {sc.scheduledShifts} / {sc.requiredSlots}
                      </TableCell>
                      <TableCell>{formatCoveragePercentage(sc.coveragePercentage)}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenScopeRoster(sc.brandProcessId, sc.rosterId)}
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
            <CardTitle className="text-sm">Daily Shift Coverage &amp; Uncovered Operating Days</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeProcess.uncoveredOperatingDays.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">
                  {activeProcess.uncoveredOperatingDays.length} uncovered operating day(s):
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeProcess.uncoveredOperatingDays.slice(0, 12).map((u) => (
                    <button
                      key={`${u.brandProcessId}:${u.date}`}
                      type="button"
                      onClick={() => onOpenScopeRoster(u.brandProcessId, u.rosterId)}
                      className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] hover:bg-amber-100"
                    >
                      {u.date} · {u.brandName} ({u.scheduledStaff}/{u.requiredStaff})
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="max-h-72 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Operating Brands</TableHead>
                    <TableHead>Missing Rules</TableHead>
                    <TableHead>Scheduled / Req</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeProcess.dailyCoverage
                    .filter((d) => d.operatingBrands > 0 || d.missingRuleBrands > 0)
                    .map((d) => (
                      <TableRow key={d.date}>
                        <TableCell className="text-xs font-medium">
                          {d.date} ({d.dayLabel})
                        </TableCell>
                        <TableCell className="text-xs">{d.operatingBrands}</TableCell>
                        <TableCell className="text-xs text-red-700">
                          {d.missingRuleBrands > 0 ? d.missingRuleBrands : "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {d.scheduledStaff} / {d.requiredStaff}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Assigned Employees &amp; Capacity Conflicts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
              {activeProcess.assignedEmployees.map((emp) => (
                <div
                  key={emp.employeeId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-900">
                      {emp.employeeName} ({emp.employeeCode})
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {emp.brands.map((b) => `${b.brandName} ${b.allocationPercentage}%`).join(" · ")}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenEmployeeView(emp.employeeId)}
                  >
                    <CalendarDays className="mr-1 h-3.5 w-3.5" />
                    Calendar
                  </Button>
                </div>
              ))}
            </div>
            {activeProcess.relevantConflicts.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-800">
                  Relevant Conflicts ({activeProcess.relevantConflicts.length})
                </p>
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {activeProcess.relevantConflicts.slice(0, 15).map((c) => (
                    <div key={c.key} className="rounded border border-border p-2 text-xs">
                      <div className="mb-0.5 flex items-center gap-1.5">
                        <Badge variant="outline" className={conflictSeverityClass(c.severity)}>
                          {c.severity}
                        </Badge>
                        <span className="font-medium">{c.brandName}</span>
                        {c.date && <span className="text-muted-foreground">{c.date}</span>}
                      </div>
                      <p className="text-slate-700">{c.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
