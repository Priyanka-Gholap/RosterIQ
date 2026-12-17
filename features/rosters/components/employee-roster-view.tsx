"use client";

import * as React from "react";
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  ExternalLink,
  Gauge,
  User,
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
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import {
  conflictSeverityClass,
  formatTimeInZone,
  RosterMetricCard,
} from "@/features/rosters/components/roster-shared-ui";

interface EmployeeRosterViewProps {
  snapshot: MonthlyOperationalSnapshot;
  initialEmployeeId?: string | null;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
}

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function EmployeeRosterView({
  snapshot,
  initialEmployeeId,
  onOpenScopeRoster,
}: EmployeeRosterViewProps) {
  const [selection, setSelection] = React.useState<{
    initial: string | null | undefined;
    value: string;
  }>({ initial: initialEmployeeId, value: initialEmployeeId ?? "" });
  const selectedEmployeeId =
    selection.initial === initialEmployeeId ? selection.value : (initialEmployeeId ?? "");
  const setSelectedEmployeeId = (value: string) =>
    setSelection({ initial: initialEmployeeId, value });

  const activeEmp =
    (selectedEmployeeId
      ? snapshot.employees.find((e) => e.employeeId === selectedEmployeeId)
      : undefined) ??
    (initialEmployeeId
      ? snapshot.employees.find((e) => e.employeeId === initialEmployeeId)
      : undefined) ??
    snapshot.employees.find((e) => e.totalScheduledShifts > 0 || e.isMultiBrand) ??
    snapshot.employees[0];
  const effectiveEmployeeId = activeEmp?.employeeId ?? "";

  const firstDayOffset = React.useMemo(() => {
    const first = activeEmp?.calendarDays[0]?.date;
    if (!first) return 0;
    const dow = new Date(`${first}T00:00:00.000Z`).getUTCDay();
    return (dow + 6) % 7;
  }, [activeEmp]);

  if (!activeEmp) {
    return (
      <Card className="border-border bg-white shadow-xs">
        <EmptyStateBlock
          title="No employees found"
          description="Add employees and assignments to inspect employee-level calendars."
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
                <User className="h-4 w-4 text-cyan-700" />
                Employee Monthly Calendar &amp; Cross-Brand Commitments — {snapshot.periodLabel}
              </CardTitle>
              <CardDescription>
                Combined view of all assigned brands and processes, shifts, weekly offs, holidays, leaves, Comp-Offs, workload, and conflicts.
              </CardDescription>
            </div>
            <div className="w-full sm:w-80">
              <Select value={effectiveEmployeeId} onValueChange={setSelectedEmployeeId}>
                <SelectTrigger aria-label="Select employee">
                  <SelectValue placeholder="Choose employee" />
                </SelectTrigger>
                <SelectContent>
                  {snapshot.employees.map((emp) => (
                    <SelectItem key={emp.employeeId} value={emp.employeeId}>
                      {emp.employeeCode} — {emp.name}
                      {emp.isMultiBrand ? " (Multi-brand)" : emp.isMultiProcess ? " (Multi-process)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className="bg-slate-50">
            {activeEmp.designation}
          </Badge>
          <Badge variant="outline">{activeEmp.podName ?? "No pod"}</Badge>
          <Badge variant="outline">{activeEmp.weeklyCapacityHours}h/week capacity</Badge>
          <Badge
            variant="outline"
            className={
              activeEmp.totalActiveAllocationPercentage > 100
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-cyan-200 bg-cyan-50 text-cyan-800"
            }
          >
            Total allocation: {activeEmp.totalActiveAllocationPercentage}%
          </Badge>
          {activeEmp.isMultiBrand && (
            <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-800">
              Multi-brand commitment
            </Badge>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <RosterMetricCard
          label="Scheduled Shifts / Hours"
          value={`${activeEmp.totalScheduledShifts} / ${activeEmp.totalScheduledHours}h`}
          sublabel={`Target monthly cap: ${activeEmp.monthlyTargetCapacityHours}h`}
          icon={<Clock3 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Allocation Utilization"
          value={
            activeEmp.allocationUtilizationPercentage !== null
              ? `${activeEmp.allocationUtilizationPercentage}%`
              : "N/A"
          }
          sublabel={
            activeEmp.capacityUtilizationPercentage !== null
              ? `Capacity util: ${activeEmp.capacityUtilizationPercentage}%`
              : undefined
          }
          icon={<Gauge className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Weekly Offs / Holidays"
          value={`${activeEmp.weeklyOffDaysCount} / ${activeEmp.holidayDaysCount}`}
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Approved Leave / Comp-Off"
          value={`${activeEmp.approvedLeaveDaysCount} / ${activeEmp.compOffDaysCount}`}
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Employee Conflicts"
          value={activeEmp.conflicts.length}
          sublabel={`Overlap: ${activeEmp.conflictBreakdown.overlappingShifts} · Rest: ${activeEmp.conflictBreakdown.insufficientRest} · Unavail: ${activeEmp.conflictBreakdown.unavailabilityConflicts}`}
          icon={<AlertTriangle className="h-4 w-4" />}
          critical={activeEmp.conflicts.some((c) => c.severity === "CRITICAL")}
        />
      </div>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Monthly Schedule Calendar — {activeEmp.name}</CardTitle>
          <CardDescription>
            Shows scheduled shifts across all assigned brands &amp; processes together alongside weekly offs, holidays, leaves, and Comp-Offs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500">
            {WEEKDAY_HEADERS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div
                key={`emp-pad-${idx}`}
                className="min-h-[96px] rounded-lg border border-dashed border-slate-200 bg-slate-50/50"
              />
            ))}
            {activeEmp.calendarDays.map((day) => {
              const dayNum = Number(day.date.slice(8, 10));
              return (
                <div
                  key={day.date}
                  className={`flex min-h-[96px] flex-col justify-between rounded-lg border p-2 ${
                    day.conflicts.length > 0
                      ? "border-red-200 bg-red-50/25"
                      : day.shifts.length > 0
                        ? "border-cyan-200 bg-cyan-50/20"
                        : "border-border bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">{dayNum}</span>
                    {day.conflicts.length > 0 && (
                      <Badge variant="outline" className="border-red-200 bg-red-50 px-1 py-0 text-[10px] text-red-800">
                        {day.conflicts.length}
                      </Badge>
                    )}
                  </div>
                  <div className="my-1 space-y-1">
                    {day.shifts.map((shift) => (
                      <button
                        key={shift.id}
                        type="button"
                        onClick={() => onOpenScopeRoster(shift.brandProcessId, shift.rosterId)}
                        className="block w-full rounded bg-cyan-600/10 px-1.5 py-1 text-left text-[10px] text-cyan-950 hover:bg-cyan-600/20"
                      >
                        <div className="truncate font-semibold">
                          {shift.brandName} · {shift.processName}
                        </div>
                        <div className="text-[10px] text-cyan-800">
                          {formatTimeInZone(shift.shiftStart, shift.timezone)}–
                          {formatTimeInZone(shift.shiftEnd, shift.timezone)} ({shift.hours}h)
                        </div>
                      </button>
                    ))}
                    {day.markers.map((marker, idx) => (
                      <div
                        key={`${marker.type}-${idx}`}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          marker.type === "HOLIDAY"
                            ? "bg-amber-50 text-amber-800"
                            : marker.type === "LEAVE"
                              ? "bg-violet-50 text-violet-800"
                              : marker.type === "COMP_OFF"
                                ? "bg-indigo-50 text-indigo-800"
                                : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {marker.label}
                      </div>
                    ))}
                  </div>
                  <div className="text-[10px] text-muted-foreground">{day.dayLabel}</div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Assigned Brands &amp; Processes</CardTitle>
          </CardHeader>
          <CardContent>
            {activeEmp.assignments.length === 0 ? (
              <EmptyStateBlock
                title="No assignments in this period"
                description="This employee has no active or effective Brand–Process assignments for this month."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Brand — Process</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Allocation</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeEmp.assignments.map((a) => (
                    <TableRow key={a.assignmentId}>
                      <TableCell className="font-medium text-slate-900">
                        {a.brandName} — {a.processName}
                      </TableCell>
                      <TableCell>{a.staffingMode}</TableCell>
                      <TableCell>{a.role}</TableCell>
                      <TableCell>{a.allocationPercentage}%</TableCell>
                      <TableCell>
                        <Badge variant="outline">{a.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Weekly Workload &amp; Allocation Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Week</TableHead>
                  <TableHead>Shifts</TableHead>
                  <TableHead>Scheduled / Cap</TableHead>
                  <TableHead>Utilization</TableHead>
                  <TableHead>Scope Breakdown</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeEmp.weeklyWorkload.map((wk) => (
                  <TableRow key={wk.weekStart}>
                    <TableCell className="text-xs font-medium">
                      {wk.weekStart} → {wk.weekEnd}
                    </TableCell>
                    <TableCell>{wk.shiftsCount}</TableCell>
                    <TableCell>
                      {wk.scheduledHours}h / {wk.capacityHours}h
                    </TableCell>
                    <TableCell>
                      {wk.utilizationPercentage !== null ? `${wk.utilizationPercentage}%` : "N/A"}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {wk.byScope.length === 0
                        ? "—"
                        : wk.byScope
                            .map((s) => `${s.brandName} (${s.processName}): ${s.scheduledHours}/${s.allocatedHours}h`)
                            .join(" · ")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {activeEmp.conflicts.length > 0 && (
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Conflicts &amp; Eligibility Diagnostics ({activeEmp.conflicts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {activeEmp.conflicts.map((c) => (
              <div
                key={c.key}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className={conflictSeverityClass(c.severity)}>
                      {c.severity}
                    </Badge>
                    <span className="text-xs font-medium text-slate-800">
                      {c.brandName} — {c.processName}
                    </span>
                    <span className="text-xs text-muted-foreground">{c.type.replaceAll("_", " ")}</span>
                    {c.date && <span className="text-xs text-muted-foreground">{c.date}</span>}
                  </div>
                  <p className="text-xs text-slate-700">{c.message}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenScopeRoster(c.brandProcessId, c.rosterId)}
                >
                  <ExternalLink className="mr-1 h-3.5 w-3.5" />
                  Open roster
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
