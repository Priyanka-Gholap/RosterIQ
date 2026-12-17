"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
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
  EmptyStateBlock,
  LoadingStateCard,
  StatusBanner,
} from "@/components/shared/management-feedback";
import { apiRequest } from "@/lib/api-client";
import { formatCoveragePercentage } from "@/lib/coverage";
import type { SystemReadinessSummary } from "@/types/domain";
import type { DashboardOperationalSummary } from "@/services/roster-analytics.service";
import {
  conflictSeverityClass,
  PeriodControls,
  RosterMetricCard,
  rosterStatusBadgeClass,
} from "@/features/rosters/components/roster-shared-ui";
import { RosterStatus } from "@/generated/prisma/browser";

interface OperationalDashboardProps {
  readiness: SystemReadinessSummary;
}

export function OperationalDashboard({ readiness }: OperationalDashboardProps) {
  const [data, setData] = React.useState<DashboardOperationalSummary | null>(null);
  const [period, setPeriod] = React.useState<{ year: number; month: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(
    async (targetPeriod?: { year: number; month: number } | null) => {
      setLoading(true);
      try {
        const qs = targetPeriod
          ? `?year=${targetPeriod.year}&month=${targetPeriod.month}`
          : "";
        const res = await apiRequest<DashboardOperationalSummary>(`/api/dashboard${qs}`);
        setData(res);
        setError(null);
        if (!targetPeriod) {
          setPeriod({ year: res.snapshot.year, month: res.snapshot.month });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard summary.");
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
    void apiRequest<DashboardOperationalSummary>(`/api/dashboard${qs}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
        if (!period) {
          setPeriod({ year: res.snapshot.year, month: res.snapshot.month });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load dashboard summary.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  if (loading && !data) {
    return <LoadingStateCard label="Loading live operational dashboard..." />;
  }

  const snapshot = data?.snapshot;
  const totals = snapshot?.totals;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-cyan-200 bg-cyan-50 text-cyan-800">
                <ShieldCheck className="mr-1 h-3 w-3" />
                Live Database-Backed Overview
              </Badge>
              <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                {readiness.databaseConfigured ? "PostgreSQL Connected" : "DB Env Missing"}
              </Badge>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              RosterIQ Operations Dashboard
            </h2>
            <p className="max-w-2xl text-sm text-slate-600">
              Real-time monthly scheduling coverage, roster lifecycle statuses, pending conflicts, and workforce availability computed directly from the scheduling engine.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            {snapshot && (
              <PeriodControls
                year={period?.year ?? snapshot.year}
                month={period?.month ?? snapshot.month}
                availablePeriods={data?.availablePeriods}
                onChange={(nextYear, nextMonth) => {
                  setLoading(true);
                  setPeriod({ year: nextYear, month: nextMonth });
                }}
              />
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void loadDashboard(period)}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />
      )}

      {snapshot && totals && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <RosterMetricCard
              label="Monthly Coverage"
              value={totals.coverageLabel}
              sublabel={`${totals.coveredSlots} / ${totals.requiredSlots} required slots`}
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <RosterMetricCard
              label="Scheduled / Uncovered"
              value={`${totals.totalScheduledShifts} / ${totals.uncoveredSlots}`}
              sublabel={`${totals.coveredDays} / ${totals.operatingDays} operating days covered`}
              icon={<Clock3 className="h-4 w-4" />}
            />
            <RosterMetricCard
              label="Active Employees"
              value={totals.totalEmployees}
              sublabel={`${totals.activeAssignedEmployees} assigned in period`}
              icon={<Users className="h-4 w-4" />}
            />
            <RosterMetricCard
              label="Brands & Processes"
              value={`${totals.activeBrands} / ${totals.activeProcesses}`}
              sublabel={`${totals.totalScopes} scopes across ${totals.activePods} pods`}
              icon={<Building2 className="h-4 w-4" />}
            />
            <RosterMetricCard
              label="Pending Conflicts"
              value={`${totals.criticalConflicts} crit`}
              sublabel={`${totals.groupedConflictsCount} root causes · ${totals.warningConflicts} warn`}
              icon={<AlertTriangle className="h-4 w-4" />}
              critical={totals.criticalConflicts > 0}
            />
            <RosterMetricCard
              label="Missing Working Rules"
              value={totals.missingRuleScopes}
              sublabel={`of ${totals.totalScopes} active scopes`}
              icon={<CalendarDays className="h-4 w-4" />}
              critical={totals.missingRuleScopes > 0}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Current Roster Status — {snapshot.periodLabel}
                </CardTitle>
                <CardDescription>
                  Lifecycle distribution across all {totals.totalScopes} active Brand–Process scopes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-border p-3">
                    <Badge variant="outline" className={rosterStatusBadgeClass(RosterStatus.DRAFT)}>
                      Draft
                    </Badge>
                    <p className="mt-1.5 text-2xl font-semibold text-slate-900">
                      {totals.rosterStatusCounts.DRAFT}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <Badge variant="outline" className={rosterStatusBadgeClass(RosterStatus.UNDER_REVIEW)}>
                      Under Review
                    </Badge>
                    <p className="mt-1.5 text-2xl font-semibold text-slate-900">
                      {totals.rosterStatusCounts.UNDER_REVIEW}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <Badge variant="outline" className={rosterStatusBadgeClass(RosterStatus.PUBLISHED)}>
                      Published
                    </Badge>
                    <p className="mt-1.5 text-2xl font-semibold text-slate-900">
                      {totals.rosterStatusCounts.PUBLISHED}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <Badge variant="outline" className={rosterStatusBadgeClass("NOT_GENERATED")}>
                      Not Generated
                    </Badge>
                    <p className="mt-1.5 text-2xl font-semibold text-slate-900">
                      {totals.rosterStatusCounts.NOT_GENERATED}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/rosters?view=organization&year=${snapshot.year}&month=${snapshot.month}`}>
                      Organization View <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/rosters?view=calendar&year=${snapshot.year}&month=${snapshot.month}`}>
                      Roster Calendar <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Top Pending Conflict Root Causes</CardTitle>
                <CardDescription>
                  Grouped by Brand–Process and root cause ({totals.totalConflicts} total findings).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {snapshot.groupedConflicts.length === 0 ? (
                  <EmptyStateBlock
                    title="No pending conflicts"
                    description="All active rosters in this period passed validation."
                  />
                ) : (
                  <>
                    <div className="space-y-2">
                      {snapshot.groupedConflicts.slice(0, 4).map((g) => (
                        <div key={g.groupKey} className="rounded-lg border border-border p-2.5">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <Badge variant="outline" className={conflictSeverityClass(g.severity)}>
                              {g.severity} · {g.occurrences}x
                            </Badge>
                            <span className="text-[11px] font-medium text-slate-600">
                              {g.category}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-900">
                            {g.brandName} — {g.processName}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                            {g.summaryMessage}
                          </p>
                        </div>
                      ))}
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/conflicts?year=${snapshot.year}&month=${snapshot.month}`}>
                        Open Conflict Center <ArrowRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <CalendarOff className="h-4 w-4 text-cyan-700" />
                  Upcoming Leave &amp; Availability
                </CardTitle>
                <CardDescription>
                  Approved and pending leave requests from current date onward.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {!data?.upcomingLeaves.length ? (
                  <EmptyStateBlock
                    title="No upcoming leave requests"
                    description="No approved or pending leaves are scheduled from today onward."
                  />
                ) : (
                  <div className="space-y-2">
                    {data.upcomingLeaves.slice(0, 5).map((leave) => (
                      <div
                        key={leave.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-border p-2.5"
                      >
                        <div>
                          <p className="text-xs font-medium text-slate-900">
                            {leave.employeeName} ({leave.employeeCode})
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {leave.startDate} → {leave.endDate} · {leave.leaveType} ({leave.totalDays}d)
                          </p>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          {leave.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
                <Button variant="outline" size="sm" asChild>
                  <Link href="/leaves">
                    Manage Leaves &amp; Comp-Off <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Coverage &amp; Staffing Chart by Brand</CardTitle>
                <CardDescription>
                  Visual bar comparison of covered vs required slots across brands ({snapshot.periodLabel}).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {snapshot.brands.map((brand) => {
                  const pct = brand.coveragePercentage;
                  return (
                    <div key={`chart-${brand.brandId}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">
                          {brand.brandName}{" "}
                          <span className="text-[11px] font-normal text-muted-foreground">
                            ({brand.staffingMode})
                          </span>
                        </span>
                        <span className="font-mono text-xs text-slate-700">
                          {brand.coveredSlots}/{brand.requiredSlots} ({formatCoveragePercentage(pct)})
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct === null
                              ? "bg-slate-300"
                              : pct >= 100
                                ? "bg-emerald-500"
                                : pct >= 60
                                  ? "bg-cyan-600"
                                  : "bg-amber-500"
                          }`}
                          style={{ width: `${pct === null ? 0 : Math.min(100, Math.max(2, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Pod Workload &amp; Conflict Category Breakdown</CardTitle>
                <CardDescription>
                  Scheduled hours per pod and root-cause conflict distribution.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2.5">
                  {snapshot.pods.map((pod) => {
                    const maxHours = Math.max(
                      1,
                      ...snapshot.pods.map((p) => p.totalScheduledHours),
                    );
                    const barPct = Math.round((pod.totalScheduledHours * 100) / maxHours);
                    return (
                      <div key={`pod-chart-${pod.podId ?? "none"}`} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">
                            {pod.podName} ({pod.memberCount} members)
                          </span>
                          <span className="font-mono text-xs text-slate-700">
                            {pod.totalScheduledShifts} shifts · {pod.totalScheduledHours}h
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-cyan-600 transition-all"
                            style={{ width: `${pod.totalScheduledHours > 0 ? Math.max(4, barPct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-xs font-semibold text-slate-800">
                    Conflicts by Category ({totals.totalConflicts} total)
                  </p>
                  {(() => {
                    const counts = new Map<string, number>();
                    for (const c of snapshot.conflicts) {
                      counts.set(c.category, (counts.get(c.category) ?? 0) + 1);
                    }
                    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
                    if (entries.length === 0) {
                      return <p className="text-xs text-emerald-700">Zero conflicts across all categories.</p>;
                    }
                    return (
                      <div className="grid grid-cols-2 gap-2">
                        {entries.map(([cat, count]) => (
                          <div key={cat} className="flex items-center justify-between rounded border border-border px-2.5 py-1.5 text-xs">
                            <span className="truncate text-slate-700">{cat}</span>
                            <Badge variant="secondary" className="ml-1 text-[11px]">{count}</Badge>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Coverage Snapshot by Brand</CardTitle>
                <CardDescription>
                  Consistent with Organization View and Monthly Coverage Report (N/A = 0 required shifts).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {snapshot.brands.map((brand) => (
                  <Link
                    key={brand.brandId}
                    href={`/rosters?view=brand&brandId=${brand.brandId}&year=${snapshot.year}&month=${snapshot.month}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 transition-colors hover:border-cyan-300 hover:bg-cyan-50/20"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {brand.brandName}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {brand.staffingMode}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {brand.scheduledShifts} / {brand.requiredSlots} shifts · {brand.assignedEmployees.length} employee(s)
                        {brand.missingRuleScopeCount > 0 ? ` · ${brand.missingRuleScopeCount} missing rule(s)` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={
                          brand.coveragePercentage === null
                            ? "border-slate-200 bg-slate-50 text-slate-600"
                            : brand.coveragePercentage >= 100
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                        }
                      >
                        {formatCoveragePercentage(brand.coveragePercentage)}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>

            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Recent Roster Activity</CardTitle>
                <CardDescription>
                  Latest audit trail events recorded in PostgreSQL.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {!data?.recentActivity.length ? (
                  <EmptyStateBlock
                    title="No recent roster activity"
                    description="Audit log events from generation, validation, edits, and publishing appear here."
                  />
                ) : (
                  <ol className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                    {data.recentActivity.map((log) => (
                      <li
                        key={log.id}
                        className="flex flex-col justify-between gap-1 border-l-2 border-cyan-200 pl-3 sm:flex-row sm:items-start"
                      >
                        <div className="min-w-0">
                          <Link
                            href={
                              log.scopeBrandProcessId
                                ? `/rosters?view=drafts&scopeId=${log.scopeBrandProcessId}&rosterId=${log.rosterId}`
                                : "/rosters"
                            }
                            className="text-xs font-medium text-slate-900 hover:text-cyan-700 hover:underline"
                          >
                            {log.rosterTitle}
                          </Link>
                          <p className="text-xs text-slate-600">{log.reason}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {log.changeType.replaceAll("_", " ")}
                            {log.actorName ? ` · ${log.actorName}` : ""}
                          </p>
                        </div>
                        <time className="shrink-0 text-[11px] text-muted-foreground">
                          {new Date(log.changedAt).toLocaleString()}
                        </time>
                      </li>
                    ))}
                  </ol>
                )}

                <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/reports">
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                      Operational Reports
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/simulator">
                      <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
                      What-If Simulator
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/working-rules">
                      Configure Working Rules
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
