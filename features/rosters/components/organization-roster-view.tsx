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
import { RosterStatus } from "@/generated/prisma/browser";
import { formatCoveragePercentage } from "@/lib/coverage";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import {
  RosterMetricCard,
  rosterStatusBadgeClass,
  rosterStatusLabel,
} from "@/features/rosters/components/roster-shared-ui";

interface OrganizationRosterViewProps {
  snapshot: MonthlyOperationalSnapshot;
  onOpenScopeRoster: (scopeId: string, rosterId?: string | null) => void;
}

export function OrganizationRosterView({
  snapshot,
  onOpenScopeRoster,
}: OrganizationRosterViewProps) {
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [processFilter, setProcessFilter] = React.useState("all");
  const [podFilter, setPodFilter] = React.useState("all");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");

  const filteredScopes = React.useMemo(() => {
    return snapshot.scopes.filter((scope) => {
      if (brandFilter !== "all" && scope.brandId !== brandFilter) return false;
      if (processFilter !== "all" && scope.processId !== processFilter) return false;
      if (podFilter !== "all" && !scope.podIds.includes(podFilter)) return false;
      if (
        employeeFilter !== "all" &&
        !scope.assignedEmployees.some((e) => e.employeeId === employeeFilter)
      ) {
        return false;
      }
      if (statusFilter !== "all" && scope.rosterStatus !== statusFilter) return false;
      return true;
    });
  }, [snapshot.scopes, brandFilter, processFilter, podFilter, employeeFilter, statusFilter]);

  const filteredMetrics = React.useMemo(() => {
    const employeeIds = new Set<string>();
    let scheduledShifts = 0;
    let requiredSlots = 0;
    let coveredSlots = 0;
    let critical = 0;
    let warnings = 0;
    let draftCount = 0;
    let reviewCount = 0;
    let publishedCount = 0;

    for (const sc of filteredScopes) {
      for (const emp of sc.assignedEmployees) {
        if (emp.isActive) employeeIds.add(emp.employeeId);
      }
      scheduledShifts += sc.scheduledShifts;
      requiredSlots += sc.requiredSlots;
      coveredSlots += sc.coveredSlots;
      critical += sc.criticalConflicts;
      warnings += sc.warningConflicts;
      if (sc.rosterStatus === RosterStatus.DRAFT) draftCount += 1;
      if (sc.rosterStatus === RosterStatus.UNDER_REVIEW) reviewCount += 1;
      if (sc.rosterStatus === RosterStatus.PUBLISHED) publishedCount += 1;
    }

    const uncoveredSlots = Math.max(0, requiredSlots - coveredSlots);
    const coveragePercentage =
      requiredSlots === 0 ? null : Math.round((coveredSlots * 100) / requiredSlots);

    return {
      scopeCount: filteredScopes.length,
      employeeCount: employeeIds.size,
      scheduledShifts,
      requiredSlots,
      coveredSlots,
      uncoveredSlots,
      coveragePercentage,
      critical,
      warnings,
      draftCount,
      reviewCount,
      publishedCount,
    };
  }, [filteredScopes]);

  return (
    <div className="space-y-4">
      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Organization Roster Filters</CardTitle>
          <CardDescription>
            Filter {snapshot.periodLabel} Brand–Process scopes by brand, process, pod, employee, or lifecycle status.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <Select value={brandFilter} onValueChange={setBrandFilter}>
            <SelectTrigger aria-label="Filter by brand">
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
            <SelectTrigger aria-label="Filter by process">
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
            <SelectTrigger aria-label="Filter by pod">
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
            <SelectTrigger aria-label="Filter by employee">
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

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Filter by roster status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value={RosterStatus.DRAFT}>Draft</SelectItem>
              <SelectItem value={RosterStatus.UNDER_REVIEW}>Under Review</SelectItem>
              <SelectItem value={RosterStatus.PUBLISHED}>Published</SelectItem>
              <SelectItem value="NOT_GENERATED">Not Generated</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <RosterMetricCard
          label="Active Scopes"
          value={filteredMetrics.scopeCount}
          sublabel={`${filteredMetrics.draftCount} draft · ${filteredMetrics.reviewCount} review · ${filteredMetrics.publishedCount} pub`}
          icon={<Building2 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Assigned Employees"
          value={filteredMetrics.employeeCount}
          icon={<Users className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Scheduled Shifts"
          value={filteredMetrics.scheduledShifts}
          sublabel={`${filteredMetrics.requiredSlots} required slots`}
          icon={<Clock3 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Covered / Uncovered"
          value={`${filteredMetrics.coveredSlots} / ${filteredMetrics.uncoveredSlots}`}
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Overall Coverage"
          value={formatCoveragePercentage(filteredMetrics.coveragePercentage)}
          sublabel={filteredMetrics.requiredSlots === 0 ? "No required slots configured" : undefined}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Conflicts"
          value={`${filteredMetrics.critical} crit / ${filteredMetrics.warnings} warn`}
          icon={<AlertTriangle className="h-4 w-4" />}
          critical={filteredMetrics.critical > 0}
        />
      </div>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm">
                Brand–Process Monthly Matrix ({filteredScopes.length})
              </CardTitle>
              <CardDescription>
                Scopes without active Working Rules display N/A coverage and are clearly flagged as missing configuration rather than closed days.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge variant="outline" className={rosterStatusBadgeClass(RosterStatus.DRAFT)}>
                Draft: {filteredMetrics.draftCount}
              </Badge>
              <Badge variant="outline" className={rosterStatusBadgeClass(RosterStatus.UNDER_REVIEW)}>
                Under Review: {filteredMetrics.reviewCount}
              </Badge>
              <Badge variant="outline" className={rosterStatusBadgeClass(RosterStatus.PUBLISHED)}>
                Published: {filteredMetrics.publishedCount}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredScopes.length === 0 ? (
            <EmptyStateBlock
              title="No matching Brand–Process scopes"
              description="Adjust one or more organizational filters to inspect scopes."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Brand–Process</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Pods</TableHead>
                    <TableHead>Employees</TableHead>
                    <TableHead>Scheduled / Req</TableHead>
                    <TableHead>Uncovered</TableHead>
                    <TableHead>Coverage</TableHead>
                    <TableHead>Conflicts</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredScopes.map((sc) => (
                    <TableRow key={sc.brandProcessId}>
                      <TableCell>
                        <div className="font-medium text-slate-900">
                          {sc.brandName} — {sc.processName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {sc.timezone}
                          {!sc.hasWorkingRule && (
                            <span className="ml-2 font-medium text-red-700">
                              · Missing Working Rule
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {sc.staffingMode}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[160px] truncate text-xs text-slate-600">
                        {sc.podNames.length ? sc.podNames.join(", ") : "—"}
                      </TableCell>
                      <TableCell>{sc.totalEmployees}</TableCell>
                      <TableCell>
                        {sc.scheduledShifts} / {sc.requiredSlots}
                      </TableCell>
                      <TableCell>
                        {sc.uncoveredSlots > 0 ? (
                          <span className="font-medium text-red-700">{sc.uncoveredSlots}</span>
                        ) : (
                          <span className="text-slate-500">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            sc.coveragePercentage === null
                              ? "border-slate-200 bg-slate-50 text-slate-600"
                              : sc.coveragePercentage >= 100
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                          }
                        >
                          {formatCoveragePercentage(sc.coveragePercentage)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {sc.criticalConflicts > 0 && (
                            <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                              {sc.criticalConflicts} crit
                            </Badge>
                          )}
                          {sc.warningConflicts > 0 && (
                            <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                              {sc.warningConflicts} warn
                            </Badge>
                          )}
                          {sc.criticalConflicts === 0 && sc.warningConflicts === 0 && (
                            <span className="text-xs text-emerald-700">Clear</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={rosterStatusBadgeClass(sc.rosterStatus)}>
                          {rosterStatusLabel(sc.rosterStatus)}
                          {sc.rosterVersion ? ` v${sc.rosterVersion}` : ""}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenScopeRoster(sc.brandProcessId, sc.rosterId)}
                        >
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          {sc.rosterId ? "Open" : "Draft"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
