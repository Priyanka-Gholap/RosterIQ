"use client";

import * as React from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Download,
  FileSpreadsheet,
  RefreshCw,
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  EmptyStateBlock,
  LoadingStateCard,
  StatusBanner,
} from "@/components/shared/management-feedback";
import { apiRequest } from "@/lib/api-client";
import { downloadCsvFile } from "@/lib/csv";
import {
  brandProcessReportToCsv,
  buildBrandProcessReport,
  buildConflictReport,
  buildEmployeeWorkloadReport,
  buildMonthlyCoverageReport,
  conflictReportToCsv,
  coverageReportToCsv,
  workloadReportToCsv,
} from "@/lib/reports";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import type { PeriodOption } from "@/services/roster-analytics.service";
import {
  conflictSeverityClass,
  PeriodControls,
  RosterMetricCard,
  rosterStatusBadgeClass,
  rosterStatusLabel,
} from "@/features/rosters/components/roster-shared-ui";
import { RosterStatus } from "@/generated/prisma/browser";

export function ReportsWorkspace() {
  const [period, setPeriod] = React.useState<{ year: number; month: number } | null>(null);
  const [snapshot, setSnapshot] = React.useState<MonthlyOperationalSnapshot | null>(null);
  const [availablePeriods, setAvailablePeriods] = React.useState<PeriodOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [activeTab, setActiveTab] = React.useState("coverage");
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [processFilter, setProcessFilter] = React.useState("all");
  const [podFilter, setPodFilter] = React.useState("all");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");

  const loadSnapshot = React.useCallback(
    async (targetPeriod?: { year: number; month: number } | null) => {
      setLoading(true);
      try {
        const qs = targetPeriod
          ? `?year=${targetPeriod.year}&month=${targetPeriod.month}`
          : "";
        const data = await apiRequest<{
          snapshot: MonthlyOperationalSnapshot;
          availablePeriods: PeriodOption[];
        }>(`/api/rosters/overview${qs}`);
        setSnapshot(data.snapshot);
        setAvailablePeriods(data.availablePeriods);
        setError(null);
        if (!targetPeriod) {
          setPeriod({ year: data.snapshot.year, month: data.snapshot.month });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load operational reports.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  React.useEffect(() => {
    let active = true;
    const qs = period
      ? `?year=${period.year}&month=${period.month}`
      : "";
    void apiRequest<{
      snapshot: MonthlyOperationalSnapshot;
      availablePeriods: PeriodOption[];
    }>(`/api/rosters/overview${qs}`)
      .then((data) => {
        if (!active) return;
        setSnapshot(data.snapshot);
        setAvailablePeriods(data.availablePeriods);
        setError(null);
        if (!period) {
          setPeriod({ year: data.snapshot.year, month: data.snapshot.month });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load operational reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  const filters = React.useMemo(
    () => ({
      brandId: brandFilter,
      processId: processFilter,
      podId: podFilter,
      employeeId: employeeFilter,
      rosterStatus: statusFilter,
    }),
    [brandFilter, processFilter, podFilter, employeeFilter, statusFilter],
  );

  const coverageReport = React.useMemo(
    () => (snapshot ? buildMonthlyCoverageReport(snapshot, filters) : null),
    [snapshot, filters],
  );
  const workloadRows = React.useMemo(
    () => (snapshot ? buildEmployeeWorkloadReport(snapshot, filters) : []),
    [snapshot, filters],
  );
  const conflictReport = React.useMemo(
    () => (snapshot ? buildConflictReport(snapshot, filters) : null),
    [snapshot, filters],
  );
  const brandProcessRows = React.useMemo(
    () => (snapshot ? buildBrandProcessReport(snapshot, filters) : []),
    [snapshot, filters],
  );

  if (loading && !snapshot) {
    return <LoadingStateCard label="Loading operational reports..." />;
  }

  const periodSlug = snapshot
    ? `${snapshot.year}-${String(snapshot.month).padStart(2, "0")}`
    : "period";

  function buildExportUrl(type: "all" | "coverage" | "workload" | "conflicts" | "brand-process", format: "xlsx" | "csv" = "xlsx") {
    const qs = new URLSearchParams({
      type,
      format,
      year: String(snapshot?.year ?? period?.year ?? 2027),
      month: String(snapshot?.month ?? period?.month ?? 1),
      brandId: brandFilter,
      processId: processFilter,
      podId: podFilter,
      employeeId: employeeFilter,
      rosterStatus: statusFilter,
    });
    return `/api/reports/export?${qs.toString()}`;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-cyan-700" />
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Operational Reports
            </h2>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Database-backed monthly coverage, employee workload, conflict diagnostics, and Brand–Process staffing reports with CSV exports.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          {snapshot && (
            <PeriodControls
              year={period?.year ?? snapshot.year}
              month={period?.month ?? snapshot.month}
              availablePeriods={availablePeriods}
              onChange={(y, m) => {
                setLoading(true);
                setPeriod({ year: y, month: m });
              }}
            />
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadSnapshot(period)}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
          {snapshot && (
            <Button size="sm" asChild>
              <a href={buildExportUrl("all", "xlsx")} download>
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Export Full Workbook (.xlsx)
              </a>
            </Button>
          )}
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      {snapshot && (
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Report Scope Filters — {snapshot.periodLabel}</CardTitle>
            <CardDescription>
              All report tabs and CSV exports respect the selected month and organizational filters. Zero required shifts display N/A rather than 100%.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <Select value={brandFilter} onValueChange={setBrandFilter}>
              <SelectTrigger aria-label="Report brand filter">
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
              <SelectTrigger aria-label="Report process filter">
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
              <SelectTrigger aria-label="Report pod filter">
                <SelectValue placeholder="All pods" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All pods</SelectItem>
                {snapshot.pods.map((pod) => (
                  <SelectItem key={pod.podId ?? "none"} value={pod.podId ?? "none"}>
                    {pod.podName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger aria-label="Report employee filter">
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
              <SelectTrigger aria-label="Report roster status filter">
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
      )}

      {snapshot && coverageReport && conflictReport && (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-slate-100 p-1">
            <TabsTrigger value="coverage">Monthly Coverage</TabsTrigger>
            <TabsTrigger value="workload">Employee Workload</TabsTrigger>
            <TabsTrigger value="conflicts">Conflict Report</TabsTrigger>
            <TabsTrigger value="brand-process">Brand &amp; Process</TabsTrigger>
          </TabsList>

          <TabsContent value="coverage" className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <RosterMetricCard
                label="Required Shifts"
                value={coverageReport.totals.requiredShifts}
                icon={<BarChart3 className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Scheduled Shifts"
                value={coverageReport.totals.scheduledShifts}
                icon={<BarChart3 className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Covered Shifts"
                value={coverageReport.totals.coveredShifts}
                icon={<BarChart3 className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Uncovered Shifts"
                value={coverageReport.totals.uncoveredShifts}
                icon={<AlertTriangle className="h-4 w-4" />}
                critical={coverageReport.totals.uncoveredShifts > 0}
              />
              <RosterMetricCard
                label="Coverage %"
                value={coverageReport.totals.coverageLabel}
                icon={<BarChart3 className="h-4 w-4" />}
              />
            </div>

            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-sm">Monthly Coverage Report ({coverageReport.rows.length} scopes)</CardTitle>
                  <CardDescription>Required, scheduled, covered, and uncovered shift counts by Brand–Process.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={coverageReport.rows.length === 0} asChild>
                    <a href={buildExportUrl("coverage", "xlsx")} download>
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Export .xlsx
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={coverageReport.rows.length === 0}
                    onClick={() =>
                      downloadCsvFile(
                        `rosteriq-coverage-${periodSlug}.csv`,
                        coverageReportToCsv(coverageReport.rows),
                      )
                    }
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {coverageReport.rows.length === 0 ? (
                  <EmptyStateBlock title="No matching scopes" description="Adjust filters to view coverage rows." />
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Brand — Process</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Required</TableHead>
                          <TableHead>Scheduled</TableHead>
                          <TableHead>Covered</TableHead>
                          <TableHead>Uncovered</TableHead>
                          <TableHead>Coverage</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {coverageReport.rows.map((row) => (
                          <TableRow key={row.brandProcessId}>
                            <TableCell className="font-medium text-slate-900">
                              {row.brandName} — {row.processName}
                              {!row.hasWorkingRule && (
                                <span className="ml-2 text-xs text-red-700">(Missing rule)</span>
                              )}
                            </TableCell>
                            <TableCell>{row.staffingMode}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={rosterStatusBadgeClass(row.rosterStatus as RosterStatus | "NOT_GENERATED")}
                              >
                                {rosterStatusLabel(row.rosterStatus as RosterStatus | "NOT_GENERATED")}
                              </Badge>
                            </TableCell>
                            <TableCell>{row.requiredShifts}</TableCell>
                            <TableCell>{row.scheduledShifts}</TableCell>
                            <TableCell>{row.coveredShifts}</TableCell>
                            <TableCell>{row.uncoveredShifts}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{row.coverageLabel}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="workload" className="mt-4 space-y-4">
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Users className="h-4 w-4 text-cyan-700" />
                    Employee Workload Report ({workloadRows.length} employees)
                  </CardTitle>
                  <CardDescription>
                    Scheduled hours, weekly workload average, allocation utilization, and workload distribution bands.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={workloadRows.length === 0} asChild>
                    <a href={buildExportUrl("workload", "xlsx")} download>
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Export .xlsx
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={workloadRows.length === 0}
                    onClick={() =>
                      downloadCsvFile(
                        `rosteriq-workload-${periodSlug}.csv`,
                        workloadReportToCsv(workloadRows),
                      )
                    }
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {workloadRows.length === 0 ? (
                  <EmptyStateBlock title="No matching employees" description="Adjust filters to view employee workload." />
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee</TableHead>
                          <TableHead>Pod</TableHead>
                          <TableHead>Alloc %</TableHead>
                          <TableHead>Shifts</TableHead>
                          <TableHead>Scheduled Hours</TableHead>
                          <TableHead>Avg Weekly / Cap</TableHead>
                          <TableHead>Alloc Util</TableHead>
                          <TableHead>Distribution</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {workloadRows.map((row) => (
                          <TableRow key={row.employeeId}>
                            <TableCell>
                              <div className="font-medium text-slate-900">{row.employeeName}</div>
                              <div className="text-xs text-muted-foreground">
                                {row.employeeCode}
                                {row.isMultiBrand ? " · Multi-brand" : ""}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">{row.podName}</TableCell>
                            <TableCell>{row.totalAllocationPercentage}%</TableCell>
                            <TableCell>{row.scheduledShifts}</TableCell>
                            <TableCell>{row.scheduledHours}h</TableCell>
                            <TableCell className="text-xs">
                              {row.averageWeeklyHours}h / {row.weeklyCapacityHours}h
                            </TableCell>
                            <TableCell>
                              {row.allocationUtilizationPercentage !== null
                                ? `${row.allocationUtilizationPercentage}%`
                                : "N/A"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  row.workloadBand === "Over-allocated"
                                    ? "border-red-200 bg-red-50 text-red-800"
                                    : row.workloadBand === "Balanced"
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                      : "border-slate-200 bg-slate-50 text-slate-700"
                                }
                              >
                                {row.workloadBand}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="conflicts" className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <RosterMetricCard
                label="Critical Findings"
                value={conflictReport.summary.criticalRaw}
                icon={<AlertTriangle className="h-4 w-4" />}
                critical={conflictReport.summary.criticalRaw > 0}
              />
              <RosterMetricCard
                label="Warnings"
                value={conflictReport.summary.warningRaw}
                icon={<AlertTriangle className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Informational"
                value={conflictReport.summary.infoRaw}
                icon={<BarChart3 className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Grouped Root Causes"
                value={conflictReport.summary.groupedTotal}
                sublabel={`${conflictReport.summary.rawTotal} raw occurrence(s)`}
                icon={<BarChart3 className="h-4 w-4" />}
              />
            </div>

            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-sm">Conflict Report (Grouped by Root Cause)</CardTitle>
                  <CardDescription>
                    Categories: {Object.entries(conflictReport.summary.byCategory).map(([k, v]) => `${k}: ${v}`).join(" · ") || "None"}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={conflictReport.rows.length === 0} asChild>
                    <a href={buildExportUrl("conflicts", "xlsx")} download>
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Export .xlsx
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={conflictReport.rows.length === 0}
                    onClick={() =>
                      downloadCsvFile(
                        `rosteriq-conflicts-${periodSlug}.csv`,
                        conflictReportToCsv(conflictReport.rows),
                      )
                    }
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {conflictReport.rows.length === 0 ? (
                  <EmptyStateBlock title="No conflicts found" description="No conflicts match the current filters." />
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Severity</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Brand — Process</TableHead>
                          <TableHead>Employee</TableHead>
                          <TableHead>Occurrences</TableHead>
                          <TableHead>Date Range</TableHead>
                          <TableHead>Explanation</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {conflictReport.rows.map((row) => (
                          <TableRow key={row.groupKey}>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={conflictSeverityClass(row.severity as "CRITICAL" | "WARNING" | "INFO")}
                              >
                                {row.severity}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">{row.category}</TableCell>
                            <TableCell className="text-xs font-medium text-slate-900">
                              {row.brandName} — {row.processName}
                            </TableCell>
                            <TableCell className="text-xs">{row.employeeName}</TableCell>
                            <TableCell>{row.occurrences}</TableCell>
                            <TableCell className="text-xs">{row.dateRange}</TableCell>
                            <TableCell className="max-w-sm text-xs text-slate-600">{row.message}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="brand-process" className="mt-4 space-y-4">
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Building2 className="h-4 w-4 text-cyan-700" />
                    Brand &amp; Process Staffing Report ({brandProcessRows.length} scopes)
                  </CardTitle>
                  <CardDescription>
                    Staffing requirements, employee assignments, operating days, missing rule days, and scheduling gaps.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={brandProcessRows.length === 0} asChild>
                    <a href={buildExportUrl("brand-process", "xlsx")} download>
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Export .xlsx
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={brandProcessRows.length === 0}
                    onClick={() =>
                      downloadCsvFile(
                        `rosteriq-brand-process-${periodSlug}.csv`,
                        brandProcessReportToCsv(brandProcessRows),
                      )
                    }
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {brandProcessRows.length === 0 ? (
                  <EmptyStateBlock title="No matching Brand–Process scopes" description="Adjust filters to view Brand & Process rows." />
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Brand — Process</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Headcount / Min Staff</TableHead>
                          <TableHead>Assigned Employees</TableHead>
                          <TableHead>Operating / Missing Rule Days</TableHead>
                          <TableHead>Gaps (Slots)</TableHead>
                          <TableHead>Coverage</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {brandProcessRows.map((row) => (
                          <TableRow key={row.brandProcessId}>
                            <TableCell>
                              <div className="font-medium text-slate-900">
                                {row.brandName} — {row.processName}
                              </div>
                              <div className="text-xs text-muted-foreground">{row.timezone}</div>
                            </TableCell>
                            <TableCell>{row.staffingMode}</TableCell>
                            <TableCell className="text-xs">
                              {row.headcountRequirement} · daily min: {row.minDailyStaffing}
                            </TableCell>
                            <TableCell className="max-w-xs text-xs text-slate-600">
                              {row.assignedEmployeesList}
                            </TableCell>
                            <TableCell className="text-xs">
                              {row.operatingDays} op ·{" "}
                              <span className={row.missingRuleDays > 0 ? "font-medium text-red-700" : ""}>
                                {row.missingRuleDays} missing rule
                              </span>
                            </TableCell>
                            <TableCell>{row.schedulingGapsSlots}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{row.coverageLabel}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
