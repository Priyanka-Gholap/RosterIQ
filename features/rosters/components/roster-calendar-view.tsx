"use client";

import * as React from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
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
import { EmptyStateBlock } from "@/components/shared/management-feedback";
import { RosterEntryStatus } from "@/generated/prisma/browser";
import type { MonthlyCalendarDay, MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import {
  entryStatusBadgeClass,
  entryStatusLabel,
  formatTimeInZone,
} from "@/features/rosters/components/roster-shared-ui";

interface RosterCalendarViewProps {
  snapshot: MonthlyOperationalSnapshot;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
}

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function RosterCalendarView({
  snapshot,
  onOpenScopeRoster,
}: RosterCalendarViewProps) {
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [processFilter, setProcessFilter] = React.useState("all");
  const [podFilter, setPodFilter] = React.useState("all");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [selectedDate, setSelectedDate] = React.useState<string>(
    snapshot.calendarDays[0]?.date ?? "",
  );

  const matchingScopeIds = React.useMemo(() => {
    return new Set(
      snapshot.scopes
        .filter((sc) => {
          if (brandFilter !== "all" && sc.brandId !== brandFilter) return false;
          if (processFilter !== "all" && sc.processId !== processFilter) return false;
          if (podFilter !== "all" && !sc.podIds.includes(podFilter)) return false;
          if (
            employeeFilter !== "all" &&
            !sc.assignedEmployees.some((e) => e.employeeId === employeeFilter)
          ) {
            return false;
          }
          return true;
        })
        .map((sc) => sc.brandProcessId),
    );
  }, [snapshot.scopes, brandFilter, processFilter, podFilter, employeeFilter]);

  const filteredDays = React.useMemo(() => {
    return snapshot.calendarDays.map((day) => {
      const scopeStatuses = day.scopeStatuses.filter((s) =>
        matchingScopeIds.has(s.brandProcessId),
      );
      const entries = day.entries.filter((e) => {
        if (!matchingScopeIds.has(e.brandProcessId)) return false;
        if (podFilter !== "all" && e.podId !== podFilter) return false;
        if (employeeFilter !== "all" && e.employeeId !== employeeFilter) return false;
        return true;
      });
      const requiredStaff = scopeStatuses.reduce((s, sc) => s + sc.requiredStaff, 0);
      const scheduledStaff = entries.filter(
        (e) => e.entryStatus === RosterEntryStatus.SCHEDULED,
      ).length;
      const operatingScopes = scopeStatuses.filter((s) => s.dayStatus === "OPERATING");
      const missingRuleScopes = scopeStatuses.filter(
        (s) => s.dayStatus === "CONFIGURATION_MISSING",
      );
      const holidayScopes = scopeStatuses.filter((s) => s.dayStatus === "HOLIDAY");
      const uncoveredScopes = operatingScopes.filter((s) => !s.covered);
      const conflictsOnDay = snapshot.conflicts.filter((c) => {
        if (c.date !== day.date) return false;
        if (!matchingScopeIds.has(c.brandProcessId)) return false;
        if (employeeFilter !== "all" && c.employeeId && c.employeeId !== employeeFilter) {
          return false;
        }
        return true;
      });

      return {
        ...day,
        scopeStatuses,
        entries,
        requiredStaff,
        scheduledStaff,
        operatingCount: operatingScopes.length,
        missingRuleCount: missingRuleScopes.length,
        holidayCount: holidayScopes.length,
        uncoveredCount: uncoveredScopes.length,
        criticalCount: conflictsOnDay.filter((c) => c.severity === "CRITICAL").length,
        warningCount: conflictsOnDay.filter((c) => c.severity === "WARNING").length,
      };
    });
  }, [snapshot.calendarDays, snapshot.conflicts, matchingScopeIds, podFilter, employeeFilter]);

  // Offset so Monday aligns to column 0
  const firstDayOffset = React.useMemo(() => {
    const first = snapshot.calendarDays[0]?.date;
    if (!first) return 0;
    const dow = new Date(`${first}T00:00:00.000Z`).getUTCDay();
    return (dow + 6) % 7;
  }, [snapshot.calendarDays]);

  const activeDay = filteredDays.find((d) => d.date === selectedDate) ?? filteredDays[0];

  return (
    <div className="space-y-4">
      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-cyan-700" />
                Monthly Roster Calendar — {snapshot.periodLabel}
              </CardTitle>
              <CardDescription>
                Inspect daily schedules, work/off/leave/holiday indicators, coverage, and conflicts. Click any day for full breakdown and direct roster access.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                Covered
              </Badge>
              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                Uncovered / Holiday
              </Badge>
              <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                Missing Rule / Conflict
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <Select value={brandFilter} onValueChange={setBrandFilter}>
              <SelectTrigger aria-label="Calendar brand filter">
                <SelectValue placeholder="All brands" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All brands</SelectItem>
                {snapshot.brands.map((b) => (
                  <SelectItem key={b.brandId} value={b.brandId}>
                    {b.brandName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={processFilter} onValueChange={setProcessFilter}>
              <SelectTrigger aria-label="Calendar process filter">
                <SelectValue placeholder="All processes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All processes</SelectItem>
                {snapshot.processes.map((p) => (
                  <SelectItem key={p.processId} value={p.processId}>
                    {p.processName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={podFilter} onValueChange={setPodFilter}>
              <SelectTrigger aria-label="Calendar pod filter">
                <SelectValue placeholder="All pods" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All pods</SelectItem>
                {snapshot.pods.map((pod) => (
                  <SelectItem key={pod.podId ?? "unassigned"} value={pod.podId ?? "unassigned"}>
                    {pod.podName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger aria-label="Calendar employee filter">
                <SelectValue placeholder="All employees" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All employees</SelectItem>
                {snapshot.employees.map((emp) => (
                  <SelectItem key={emp.employeeId} value={emp.employeeId}>
                    {emp.employeeCode} — {emp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500">
            {WEEKDAY_HEADERS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div key={`pad-${idx}`} className="min-h-[98px] rounded-lg border border-dashed border-slate-200 bg-slate-50/50" />
            ))}
            {filteredDays.map((day) => {
              const isSelected = day.date === activeDay?.date;
              const hasEntries = day.entries.length > 0;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDate(day.date)}
                  className={`flex min-h-[98px] flex-col justify-between rounded-lg border p-2 text-left transition-colors ${
                    isSelected
                      ? "border-cyan-500 bg-cyan-50/40 ring-1 ring-cyan-500"
                      : "border-border bg-white hover:border-cyan-300 hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900">
                      {day.dayOfMonth}
                    </span>
                    {day.criticalCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1 py-0.5 text-[10px] font-medium text-red-800">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {day.criticalCount}
                      </span>
                    )}
                  </div>

                  <div className="my-1 space-y-1">
                    {day.holidays.length > 0 && (
                      <div className="truncate rounded bg-amber-50 px-1 py-0.5 text-[10px] font-medium text-amber-800">
                        {day.holidays[0]!.name}
                      </div>
                    )}
                    {day.operatingCount > 0 && (
                      <div
                        className={`rounded px-1 py-0.5 text-[10px] font-medium ${
                          day.uncoveredCount === 0
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-amber-50 text-amber-900"
                        }`}
                      >
                        {day.scheduledStaff}/{day.requiredStaff} staff
                      </div>
                    )}
                    {day.missingRuleCount > 0 && (
                      <div className="truncate rounded bg-red-50 px-1 py-0.5 text-[10px] text-red-700">
                        {day.missingRuleCount} no rule
                      </div>
                    )}
                    {hasEntries && (
                      <div className="truncate text-[10px] text-slate-600">
                        {day.entries.slice(0, 2).map((e) => e.employeeName.split(" ")[0]).join(", ")}
                        {day.entries.length > 2 ? ` +${day.entries.length - 2}` : ""}
                      </div>
                    )}
                  </div>

                  <div className="text-[10px] text-muted-foreground">
                    {day.operatingCount === 0 && day.missingRuleCount === 0
                      ? day.holidayCount > 0
                        ? "Holiday"
                        : "Closed"
                      : `${day.operatingCount} op`}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {activeDay && (
        <DayDetailPanel
          day={activeDay}
          hasPrev={filteredDays.findIndex((d) => d.date === activeDay.date) > 0}
          hasNext={
            filteredDays.findIndex((d) => d.date === activeDay.date) <
            filteredDays.length - 1
          }
          onStepDay={(delta) => {
            const idx = filteredDays.findIndex((d) => d.date === activeDay.date);
            const next = filteredDays[idx + delta];
            if (next) setSelectedDate(next.date);
          }}
          onOpenScopeRoster={onOpenScopeRoster}
        />
      )}
    </div>
  );
}

function DayDetailPanel({
  day,
  hasPrev,
  hasNext,
  onStepDay,
  onOpenScopeRoster,
}: {
  day: MonthlyCalendarDay & {
    operatingCount: number;
    missingRuleCount: number;
    holidayCount: number;
    uncoveredCount: number;
    criticalCount: number;
    warningCount: number;
  };
  hasPrev: boolean;
  hasNext: boolean;
  onStepDay: (delta: -1 | 1) => void;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-sm">
              Daily Entries — {day.date} ({day.dayLabel})
            </CardTitle>
            <CardDescription>
              Scheduled shifts, weekly offs, leaves, Comp-Offs, and holidays on this date.
            </CardDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous day"
              disabled={!hasPrev}
              onClick={() => onStepDay(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next day"
              disabled={!hasNext}
              onClick={() => onStepDay(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {day.entries.length === 0 ? (
            <EmptyStateBlock
              title="No roster entries on this date"
              description="No scheduled shifts or availability markers match the active filters for this date."
            />
          ) : (
            <div className="space-y-2">
              {day.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {entry.employeeName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {entry.employeeCode}
                      </span>
                      <Badge variant="outline" className={entryStatusBadgeClass(entry.entryStatus)}>
                        {entryStatusLabel(entry.entryStatus)}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      {entry.brandName} — {entry.processName}
                      {entry.podName ? ` · ${entry.podName}` : ""}
                    </p>
                    {entry.entryStatus === RosterEntryStatus.SCHEDULED && (
                      <p className="text-xs text-muted-foreground">
                        {formatTimeInZone(entry.shiftStart, entry.timezone)}–
                        {formatTimeInZone(entry.shiftEnd, entry.timezone)} ({entry.timezone}) · {entry.hours}h
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenScopeRoster(entry.brandProcessId, entry.rosterId)}
                  >
                    <ExternalLink className="mr-1 h-3.5 w-3.5" />
                    Open roster
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">
            Scope Coverage &amp; Rule Status — {day.date}
          </CardTitle>
          <CardDescription>
            Distinguishes operating windows, closed days, holidays, and missing Working Rules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {day.scopeStatuses.map((sc) => (
              <div
                key={sc.brandProcessId}
                className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-900">
                    {sc.brandName} — {sc.processName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {sc.dayStatus === "CONFIGURATION_MISSING"
                      ? "Missing active Working Rule"
                      : sc.dayStatus === "HOLIDAY"
                        ? `Holiday: ${sc.holidayName ?? "Closed"}`
                        : sc.dayStatus === "CLOSED"
                          ? "Closed non-operating day"
                          : `${sc.startTime ?? ""}–${sc.endTime ?? ""} · ${sc.scheduledStaff}/${sc.requiredStaff} staff`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className={
                      sc.dayStatus === "CONFIGURATION_MISSING"
                        ? "border-red-200 bg-red-50 text-red-800"
                        : sc.dayStatus === "HOLIDAY"
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : sc.dayStatus === "CLOSED"
                            ? "border-slate-200 bg-slate-100 text-slate-600"
                            : sc.covered
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-red-200 bg-red-50 text-red-800"
                    }
                  >
                    {sc.dayStatus === "CONFIGURATION_MISSING"
                      ? "No rule"
                      : sc.dayStatus === "HOLIDAY"
                        ? "Holiday"
                        : sc.dayStatus === "CLOSED"
                          ? "Closed"
                          : sc.covered
                            ? "Covered"
                            : "Uncovered"}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenScopeRoster(sc.brandProcessId, sc.rosterId)}
                  >
                    Open
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
