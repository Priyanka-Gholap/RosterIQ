"use client";

import * as React from "react";
import {
  AlertTriangle,
  Clock3,
  ExternalLink,
  Layers,
  UserCheck,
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

interface PodRosterViewProps {
  snapshot: MonthlyOperationalSnapshot;
  initialPodId?: string | null;
  onOpenEmployeeView: (employeeId: string) => void;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
}

export function PodRosterView({
  snapshot,
  initialPodId,
  onOpenEmployeeView,
  onOpenScopeRoster,
}: PodRosterViewProps) {
  const [selection, setSelection] = React.useState<{
    initial: string | null | undefined;
    value: string;
  }>({ initial: initialPodId, value: initialPodId ?? "" });
  const selectedPodId =
    selection.initial === initialPodId ? selection.value : (initialPodId ?? "");
  const setSelectedPodId = (value: string) =>
    setSelection({ initial: initialPodId, value });

  const activePod =
    (selectedPodId
      ? snapshot.pods.find((p) => p.podId === selectedPodId)
      : undefined) ??
    (initialPodId
      ? snapshot.pods.find((p) => p.podId === initialPodId)
      : undefined) ??
    snapshot.pods[0];
  const effectivePodId = activePod?.podId ?? "";

  if (!activePod) {
    return (
      <Card className="border-border bg-white shadow-xs">
        <EmptyStateBlock
          title="No pods found"
          description="Create pods and assign employees to view pod-level rosters."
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
                <Layers className="h-4 w-4 text-cyan-700" />
                Pod-Level Roster &amp; Workload — {snapshot.periodLabel}
              </CardTitle>
              <CardDescription>
                Compare pod member assignments, scheduled shifts, weekly offs, leaves, coverage gaps, and scheduling problems.
              </CardDescription>
            </div>
            <div className="w-full sm:w-72">
              <Select value={effectivePodId} onValueChange={setSelectedPodId}>
                <SelectTrigger aria-label="Select pod">
                  <SelectValue placeholder="Choose pod" />
                </SelectTrigger>
                <SelectContent>
                  {snapshot.pods.map((pod) => (
                    <SelectItem key={pod.podId ?? "none"} value={pod.podId ?? ""}>
                      {pod.podName} ({pod.memberCount} members)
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
                  <TableHead>Pod</TableHead>
                  <TableHead>Lead</TableHead>
                  <TableHead>Members</TableHead>
                  <TableHead>Scheduled Shifts</TableHead>
                  <TableHead>Total Hours</TableHead>
                  <TableHead>Coverage Gaps</TableHead>
                  <TableHead>Conflicts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snapshot.pods.map((pod) => {
                  const selected = pod.podId === activePod.podId;
                  return (
                    <TableRow
                      key={pod.podId ?? "none"}
                      className={selected ? "bg-cyan-50/40" : "cursor-pointer hover:bg-slate-50"}
                      onClick={() => pod.podId && setSelectedPodId(pod.podId)}
                    >
                      <TableCell className="font-medium text-slate-900">
                        {pod.podName}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {pod.lead ? `${pod.lead.name} (${pod.lead.employeeCode})` : "—"}
                      </TableCell>
                      <TableCell>{pod.memberCount}</TableCell>
                      <TableCell>{pod.totalScheduledShifts}</TableCell>
                      <TableCell>{pod.totalScheduledHours}h</TableCell>
                      <TableCell>
                        {pod.coverageGapsCount > 0 ? (
                          <span className="font-medium text-red-700">{pod.coverageGapsCount} uncovered</span>
                        ) : (
                          <span className="text-slate-500">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {pod.criticalConflictCount > 0 ? (
                          <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                            {pod.criticalConflictCount} critical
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <RosterMetricCard
          label="Pod Members"
          value={activePod.memberCount}
          sublabel={activePod.lead ? `Lead: ${activePod.lead.name}` : "No lead assigned"}
          icon={<Users className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Scheduled Shifts / Hours"
          value={`${activePod.totalScheduledShifts} / ${activePod.totalScheduledHours}h`}
          icon={<Clock3 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Affected Coverage Gaps"
          value={activePod.coverageGapsCount}
          sublabel={`${activePod.affectedScopes.length} linked Brand–Process scope(s)`}
          icon={<UserCheck className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Pod Conflicts"
          value={`${activePod.criticalConflictCount} crit / ${activePod.warningConflictCount} warn`}
          icon={<AlertTriangle className="h-4 w-4" />}
          critical={activePod.criticalConflictCount > 0}
        />
      </div>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">{activePod.podName} — Member Workload &amp; Availability</CardTitle>
          <CardDescription>
            Employees with scheduling conflicts, over-allocation, or zero capacity utilization are flagged.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Assignments</TableHead>
                  <TableHead>Alloc %</TableHead>
                  <TableHead>Shifts / Hours</TableHead>
                  <TableHead>Weekly Offs / Leaves</TableHead>
                  <TableHead>Utilization</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activePod.members.map((member) => (
                  <TableRow key={member.employeeId}>
                    <TableCell>
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        <span>{member.employeeName}</span>
                        {member.isLead && (
                          <Badge variant="secondary" className="text-[10px]">
                            Lead
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {member.employeeCode} · {member.weeklyCapacityHours}h/wk
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs text-xs">
                      {member.assignments.length === 0 ? (
                        <span className="text-muted-foreground">Unassigned</span>
                      ) : (
                        <div className="space-y-0.5">
                          {member.assignments.map((a) => (
                            <div key={a.brandProcessId} className="truncate">
                              {a.brandName} — {a.processName} ({a.allocationPercentage}%)
                            </div>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          member.totalActiveAllocationPercentage > 100
                            ? "border-red-200 bg-red-50 text-red-800"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }
                      >
                        {member.totalActiveAllocationPercentage}%
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {member.scheduledShifts} ({member.scheduledHours}h)
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {member.weeklyOffDays} off · {member.approvedLeaveDays} leave · {member.compOffDays} comp
                    </TableCell>
                    <TableCell>
                      {member.capacityUtilizationPercentage !== null
                        ? `${member.capacityUtilizationPercentage}%`
                        : "N/A"}
                    </TableCell>
                    <TableCell>
                      {member.hasSchedulingProblem ? (
                        <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                          {member.criticalConflictCount} conflict(s)
                        </Badge>
                      ) : member.assignments.length === 0 ? (
                        <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
                          Reserve
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                          Healthy
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenEmployeeView(member.employeeId)}
                      >
                        Calendar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Coverage Gaps in Pod-Staffed Scopes</CardTitle>
          </CardHeader>
          <CardContent>
            {activePod.affectedScopes.length === 0 ? (
              <EmptyStateBlock
                title="No assigned scopes"
                description="Members of this pod currently have no active Brand–Process assignments."
              />
            ) : (
              <div className="space-y-2">
                {activePod.affectedScopes.map((sc) => (
                  <div
                    key={sc.brandProcessId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-900">
                        {sc.brandName} — {sc.processName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {sc.coveredSlots} / {sc.requiredSlots} covered ({formatCoveragePercentage(sc.coveragePercentage)}) · {sc.uncoveredSlots} gap(s)
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenScopeRoster(sc.brandProcessId, sc.rosterId)}
                    >
                      <ExternalLink className="mr-1 h-3.5 w-3.5" />
                      Open
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Conflicts Affecting {activePod.podName}</CardTitle>
          </CardHeader>
          <CardContent>
            {activePod.conflicts.length === 0 ? (
              <EmptyStateBlock
                title="No conflicts affecting this pod"
                description="All pod assignments and schedules are conflict-free."
              />
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {activePod.conflicts.slice(0, 25).map((c) => (
                  <div key={c.key} className="rounded-lg border border-border p-2.5">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className={conflictSeverityClass(c.severity)}>
                        {c.severity}
                      </Badge>
                      <span className="text-xs font-medium text-slate-800">
                        {c.brandName} — {c.processName}
                      </span>
                      {c.date && <span className="text-xs text-muted-foreground">{c.date}</span>}
                    </div>
                    <p className="text-xs text-slate-700">{c.message}</p>
                  </div>
                ))}
                {activePod.conflicts.length > 25 && (
                  <p className="text-xs text-muted-foreground">
                    Showing first 25 of {activePod.conflicts.length} conflicts. Open Conflict Center for full root-cause grouping.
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
