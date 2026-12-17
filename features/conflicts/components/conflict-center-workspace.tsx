"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ExternalLink,
  Layers,
  RefreshCw,
  ShieldCheck,
  UserCheck,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyStateBlock,
  LoadingStateCard,
  StatusBanner,
} from "@/components/shared/management-feedback";
import { apiRequest } from "@/lib/api-client";
import type { BackupSuggestionReport } from "@/lib/backup-suggestions";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import {
  filterConflicts,
  filterGroupedConflicts,
} from "@/lib/reports";
import type { PeriodOption } from "@/services/roster-analytics.service";
import {
  conflictSeverityClass,
  PeriodControls,
  RosterMetricCard,
  rosterStatusBadgeClass,
  rosterStatusLabel,
} from "@/features/rosters/components/roster-shared-ui";

const CATEGORIES = [
  "Configuration",
  "Staffing & Coverage",
  "Capacity & Allocation",
  "Shift Timing & Rest",
  "Availability & Leave",
  "Assignment & Eligibility",
];

export function ConflictCenterWorkspace() {
  const searchParams = useSearchParams();
  const urlYear = searchParams.get("year");
  const urlMonth = searchParams.get("month");

  const [period, setPeriod] = React.useState<{ year: number; month: number } | null>(() => {
    const y = urlYear ? Number(urlYear) : null;
    const m = urlMonth ? Number(urlMonth) : null;
    return y && m && Number.isInteger(y) && Number.isInteger(m) ? { year: y, month: m } : null;
  });
  const [snapshot, setSnapshot] = React.useState<MonthlyOperationalSnapshot | null>(null);
  const [availablePeriods, setAvailablePeriods] = React.useState<PeriodOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [revalidatingRosterId, setRevalidatingRosterId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const [viewMode, setViewMode] = React.useState<"grouped" | "all">("grouped");
  const [severityFilter, setSeverityFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [processFilter, setProcessFilter] = React.useState("all");
  const [podFilter, setPodFilter] = React.useState("all");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [backupModalOpen, setBackupModalOpen] = React.useState(false);
  const [backupLoading, setBackupLoading] = React.useState(false);
  const [backupReport, setBackupReport] = React.useState<BackupSuggestionReport | null>(null);
  const [backupError, setBackupError] = React.useState<string | null>(null);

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
        setError(err instanceof Error ? err.message : "Could not load conflicts.");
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
        setError(err instanceof Error ? err.message : "Could not load conflicts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  async function handleSuggestBackup(
    rosterId: string,
    shiftDate: string,
    excludeEmployeeId?: string | null,
  ) {
    setBackupModalOpen(true);
    setBackupLoading(true);
    setBackupReport(null);
    setBackupError(null);
    try {
      const qs = new URLSearchParams({ shiftDate });
      if (excludeEmployeeId) qs.set("excludeEmployeeId", excludeEmployeeId);
      const { result } = await apiRequest<{ result: BackupSuggestionReport }>(
        `/api/rosters/${rosterId}/backup-suggestions?${qs.toString()}`,
      );
      setBackupReport(result);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Could not load backup suggestions.");
    } finally {
      setBackupLoading(false);
    }
  }

  async function handleRevalidate(rosterId: string, label: string) {
    setRevalidatingRosterId(rosterId);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiRequest<{ item: { status: string; analysis: { conflicts: unknown[] } } }>(
        `/api/rosters/${rosterId}/validate`,
        { method: "POST" },
      );
      setSuccess(
        `Revalidated ${label}: status is now ${res.item.status.replaceAll("_", " ")}.`,
      );
      await loadSnapshot(period);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revalidate roster.");
    } finally {
      setRevalidatingRosterId(null);
    }
  }

  const filterParams = React.useMemo(
    () => ({
      severity: severityFilter,
      category: categoryFilter,
      brandId: brandFilter,
      processId: processFilter,
      podId: podFilter,
      employeeId: employeeFilter,
    }),
    [severityFilter, categoryFilter, brandFilter, processFilter, podFilter, employeeFilter],
  );

  const groupedConflicts = React.useMemo(
    () => (snapshot ? filterGroupedConflicts(snapshot.groupedConflicts, filterParams) : []),
    [snapshot, filterParams],
  );
  const rawConflicts = React.useMemo(
    () => (snapshot ? filterConflicts(snapshot.conflicts, filterParams) : []),
    [snapshot, filterParams],
  );

  if (loading && !snapshot) {
    return <LoadingStateCard label="Loading organization-wide Conflict Center..." />;
  }

  const criticalCount = rawConflicts.filter((c) => c.severity === "CRITICAL").length;
  const warningCount = rawConflicts.filter((c) => c.severity === "WARNING").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Conflict Center
            </h2>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Organization-wide conflict diagnostics across all Brand–Process scopes. Repeated daily root causes are grouped cleanly by default while preserving full daily detail on demand.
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
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && <StatusBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <RosterMetricCard
          label="Grouped Root Causes"
          value={groupedConflicts.length}
          sublabel="Deduplicated across dates"
          icon={<Layers className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Total Occurrences"
          value={rawConflicts.length}
          sublabel="Matching current filters"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <RosterMetricCard
          label="Critical (Blocks Publish)"
          value={criticalCount}
          icon={<AlertTriangle className="h-4 w-4" />}
          critical={criticalCount > 0}
        />
        <RosterMetricCard
          label="Warnings"
          value={warningCount}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      {snapshot && (
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm">Conflict Filters</CardTitle>
                <CardDescription>
                  Filter by severity, category, brand, process, pod, or employee.
                </CardDescription>
              </div>
              <div className="flex gap-1.5">
                <Button
                  variant={viewMode === "grouped" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setViewMode("grouped")}
                >
                  Grouped Root Causes ({groupedConflicts.length})
                </Button>
                <Button
                  variant={viewMode === "all" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setViewMode("all")}
                >
                  All Occurrences ({rawConflicts.length})
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Select value={severityFilter} onValueChange={setSeverityFilter}>
              <SelectTrigger aria-label="Filter conflict severity">
                <SelectValue placeholder="Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All severities</SelectItem>
                <SelectItem value="CRITICAL">Critical</SelectItem>
                <SelectItem value="WARNING">Warning</SelectItem>
                <SelectItem value="INFO">Informational</SelectItem>
              </SelectContent>
            </Select>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filter conflict category">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={brandFilter} onValueChange={setBrandFilter}>
              <SelectTrigger aria-label="Filter conflict brand">
                <SelectValue placeholder="Brand" />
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
              <SelectTrigger aria-label="Filter conflict process">
                <SelectValue placeholder="Process" />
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
              <SelectTrigger aria-label="Filter conflict pod">
                <SelectValue placeholder="Pod" />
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
              <SelectTrigger aria-label="Filter conflict employee">
                <SelectValue placeholder="Employee" />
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
          </CardContent>
        </Card>
      )}

      {snapshot && (
        <Card className="border-border bg-white shadow-xs">
          <CardContent className="pt-5">
            {viewMode === "grouped" ? (
              groupedConflicts.length === 0 ? (
                <EmptyStateBlock
                  title="No matching conflicts"
                  description="No conflict groups match the selected filters."
                />
              ) : (
                <div className="space-y-3">
                  {groupedConflicts.map((g) => (
                    <article
                      key={g.groupKey}
                      className="rounded-lg border border-border p-4"
                    >
                      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className={conflictSeverityClass(g.severity)}>
                              {g.severity}
                            </Badge>
                            <Badge variant="secondary" className="text-[11px]">
                              {g.category}
                            </Badge>
                            <span className="text-xs font-semibold text-slate-700">
                              {g.type.replaceAll("_", " ")}
                            </span>
                            <Badge variant="outline" className="text-[11px]">
                              {g.occurrences} occurrence(s) · {g.dateRangeLabel}
                            </Badge>
                            <Badge variant="outline" className={rosterStatusBadgeClass(g.rosterStatus)}>
                              {rosterStatusLabel(g.rosterStatus)}
                            </Badge>
                          </div>
                          <p className="text-sm font-semibold text-slate-900">
                            {g.brandName} — {g.processName}
                            {g.employeeName ? ` · ${g.employeeName} (${g.employeeCode})` : ""}
                          </p>
                          <p className="text-sm text-slate-700">{g.summaryMessage}</p>
                          <p className="text-xs text-muted-foreground">
                            Recommended action: {g.correctiveAction}
                          </p>
                          {g.podNames.length > 0 && (
                            <p className="text-[11px] text-muted-foreground">
                              Pod(s): {g.podNames.join(", ")}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {g.rosterId &&
                            g.dates[0] &&
                            (g.type === "STAFFING_SHORTAGE" ||
                              g.type === "APPROVED_LEAVE_CONFLICT" ||
                              g.type === "WEEKLY_OFF_CONFLICT" ||
                              g.type === "COMPOFF_USAGE_INVALID") && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void handleSuggestBackup(
                                    g.rosterId!,
                                    g.dates[0]!,
                                    g.employeeId,
                                  )
                                }
                              >
                                <UserCheck className="mr-1 h-3.5 w-3.5" />
                                Suggest Backup
                              </Button>
                            )}
                          {g.rosterId &&
                            (g.rosterStatus === "DRAFT" || g.rosterStatus === "UNDER_REVIEW") && (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={revalidatingRosterId === g.rosterId}
                                onClick={() =>
                                  void handleRevalidate(
                                    g.rosterId!,
                                    `${g.brandName} — ${g.processName}`,
                                  )
                                }
                              >
                                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                                {revalidatingRosterId === g.rosterId
                                  ? "Revalidating..."
                                  : "Revalidate"}
                              </Button>
                            )}
                          <Button variant="outline" size="sm" asChild>
                            <Link
                              href={`/rosters?view=drafts&year=${snapshot.year}&month=${snapshot.month}&scopeId=${g.brandProcessId}${g.rosterId ? `&rosterId=${g.rosterId}` : ""}`}
                            >
                              <ExternalLink className="mr-1 h-3.5 w-3.5" />
                              Open roster
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : rawConflicts.length === 0 ? (
              <EmptyStateBlock
                title="No matching conflicts"
                description="No individual conflict occurrences match the selected filters."
              />
            ) : (
              <div className="space-y-2.5">
                {rawConflicts.slice(0, 150).map((c) => (
                  <article key={c.key} className="rounded-lg border border-border p-3">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className={conflictSeverityClass(c.severity)}>
                            {c.severity}
                          </Badge>
                          <Badge variant="secondary" className="text-[11px]">
                            {c.category}
                          </Badge>
                          <span className="text-xs font-medium text-slate-700">
                            {c.brandName} — {c.processName}
                          </span>
                          {c.date && (
                            <span className="text-xs text-muted-foreground">{c.date}</span>
                          )}
                          {c.employeeName && (
                            <span className="text-xs text-slate-700">· {c.employeeName}</span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-slate-900">{c.message}</p>
                        <p className="text-[11px] text-muted-foreground">{c.correctiveAction}</p>
                      </div>
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          href={`/rosters?view=drafts&year=${snapshot.year}&month=${snapshot.month}&scopeId=${c.brandProcessId}${c.rosterId ? `&rosterId=${c.rosterId}` : ""}`}
                        >
                          <ExternalLink className="mr-1 h-3.5 w-3.5" />
                          Open
                        </Link>
                      </Button>
                    </div>
                  </article>
                ))}
                {rawConflicts.length > 150 && (
                  <p className="text-xs text-muted-foreground">
                    Showing first 150 of {rawConflicts.length} occurrences. Switch to Grouped Root Causes or narrow filters to inspect all findings.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={backupModalOpen} onOpenChange={setBackupModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Backup Employee Suggestions</DialogTitle>
            <DialogDescription>
              {backupReport
                ? `${backupReport.brandName} — ${backupReport.processName} on ${backupReport.shiftDate}`
                : "Ranked replacement candidates evaluated against assignments, leaves, weekly offs, capacity, and rest windows."}
            </DialogDescription>
          </DialogHeader>
          {backupError && <StatusBanner variant="error" message={backupError} />}
          {backupLoading ? (
            <LoadingStateCard label="Ranking eligible backup candidates..." />
          ) : backupReport ? (
            <div className="space-y-3">
              <div className="text-xs text-muted-foreground">
                {backupReport.eligibleCount} eligible · {backupReport.unavailableCount} unavailable assigned candidate(s)
              </div>
              {backupReport.candidates.length === 0 ? (
                <EmptyStateBlock
                  title="No assigned candidates"
                  description="No employees are currently assigned to this Brand–Process."
                />
              ) : (
                <div className="space-y-2">
                  {backupReport.candidates.map((c) => (
                    <div
                      key={c.employeeId}
                      className={`rounded-lg border p-3 text-xs ${
                        c.eligible ? "border-emerald-200 bg-emerald-50/30" : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {c.rank !== null && (
                            <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800">
                              Rank #{c.rank} · Score {c.score}
                            </Badge>
                          )}
                          <span className="font-semibold text-slate-900">
                            {c.employeeName} ({c.employeeCode})
                          </span>
                          <Badge variant="secondary" className="text-[10px]">
                            {c.assignmentRole ?? "N/A"} · {c.allocationPercentage}%
                          </Badge>
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            c.eligible
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-red-200 bg-red-50 text-red-800"
                          }
                        >
                          {c.eligible ? "Eligible" : "Unavailable"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-slate-600">
                        Weekly: {c.weeklyHoursUsed}/{c.weeklyCapacityHours}h used ({c.remainingWeeklyHours}h remaining) · Scope headroom: {c.remainingScopeHours}h
                      </p>
                      <p className={`mt-1 ${c.eligible ? "text-emerald-800" : "text-red-700"}`}>
                        {c.eligible ? c.reasons.join(" ") : c.blockingReasons.join(" ")}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {backupReport.crossProcessUnassigned.length > 0 && (
                <div className="rounded-lg border border-border bg-white p-3 text-xs">
                  <p className="font-semibold text-slate-800">
                    Cross-Brand {backupReport.processName} Peers (Require Assignment)
                  </p>
                  <div className="mt-1.5 space-y-1 text-muted-foreground">
                    {backupReport.crossProcessUnassigned.map((p) => (
                      <p key={p.employeeId}>
                        <span className="font-medium text-slate-800">{p.employeeName} ({p.employeeCode})</span>: {p.reasons.join(" ")}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
