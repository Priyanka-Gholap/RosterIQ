"use client";

import * as React from "react";
import {
  AlertTriangle,
  FlaskConical,
  Play,
  ShieldCheck,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  EmptyStateBlock,
  LoadingStateCard,
  StatusBanner,
} from "@/components/shared/management-feedback";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { AssignmentRole, DayOfWeek, HolidayScope, LeaveType } from "@/generated/prisma/browser";
import { apiRequest } from "@/lib/api-client";
import { formatCoveragePercentage } from "@/lib/coverage";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import type { AvailabilityImpactResult } from "@/services/change-management.service";
import type { PeriodOption } from "@/services/roster-analytics.service";
import type {
  WhatIfScenarioInput,
  WhatIfScenarioType,
  WhatIfSimulationResult,
} from "@/services/simulator.service";
import {
  conflictSeverityClass,
  PeriodControls,
  RosterMetricCard,
} from "@/features/rosters/components/roster-shared-ui";

export function SimulatorWorkspace() {
  const [period, setPeriod] = React.useState<{ year: number; month: number } | null>(null);
  const [snapshot, setSnapshot] = React.useState<MonthlyOperationalSnapshot | null>(null);
  const [availablePeriods, setAvailablePeriods] = React.useState<PeriodOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<WhatIfSimulationResult | null>(null);

  const [scenarioType, setScenarioType] = React.useState<WhatIfScenarioType>("EMPLOYEE_LEAVE");
  const [employeeId, setEmployeeId] = React.useState("");
  const [brandProcessId, setBrandProcessId] = React.useState("");
  const [startDate, setStartDate] = React.useState("2027-01-04");
  const [endDate, setEndDate] = React.useState("2027-01-08");
  const [unavailableWholeMonth, setUnavailableWholeMonth] = React.useState(false);
  const [leaveType, setLeaveType] = React.useState<LeaveType>(LeaveType.CASUAL);
  const [isHalfDay, setIsHalfDay] = React.useState(false);
  const [assignmentMode, setAssignmentMode] = React.useState<"ADD_OR_UPDATE" | "REMOVE">("ADD_OR_UPDATE");
  const [allocationPercentage, setAllocationPercentage] = React.useState("100");
  const [assignmentRole, setAssignmentRole] = React.useState<AssignmentRole>(AssignmentRole.PRIMARY);
  const [minStaffing, setMinStaffing] = React.useState("2");
  const [maxStaffing, setMaxStaffing] = React.useState("");

  // Phase 7A: Availability Impact Analysis state
  const [activeMode, setActiveMode] = React.useState<"what-if" | "impact">("what-if");
  const [impactType, setImpactType] = React.useState<
    "EMPLOYEE_UNAVAILABLE" | "EMPLOYEE_LEAVE" | "WEEKLY_OFF_CHANGE" | "HOLIDAY_ADDED"
  >("EMPLOYEE_UNAVAILABLE");
  const [impactWeekdays, setImpactWeekdays] = React.useState<DayOfWeek[]>([DayOfWeek.FRIDAY]);
  const [impactHolidayName, setImpactHolidayName] = React.useState("Regional Holiday");
  const [impactHolidayDate, setImpactHolidayDate] = React.useState("2027-01-15");
  const [impactHolidayScope, setImpactHolidayScope] = React.useState<HolidayScope>(HolidayScope.COMPANY_WIDE);
  const [impactBrandId, setImpactBrandId] = React.useState("");
  const [impactRunning, setImpactRunning] = React.useState(false);
  const [impactResult, setImpactResult] = React.useState<AvailabilityImpactResult | null>(null);

  React.useEffect(() => {
    let active = true;
    const qs = period ? `?year=${period.year}&month=${period.month}` : "";
    void apiRequest<{
      snapshot: MonthlyOperationalSnapshot;
      availablePeriods: PeriodOption[];
    }>(`/api/rosters/overview${qs}`)
      .then((data) => {
        if (!active) return;
        setSnapshot(data.snapshot);
        setAvailablePeriods(data.availablePeriods);
        if (!period) {
          setPeriod({ year: data.snapshot.year, month: data.snapshot.month });
        }
        const monthStr = `${data.snapshot.year}-${String(data.snapshot.month).padStart(2, "0")}`;
        setStartDate((prev) => (prev.startsWith(monthStr) ? prev : `${monthStr}-04`));
        setEndDate((prev) => (prev.startsWith(monthStr) ? prev : `${monthStr}-08`));
        setEmployeeId((curr) =>
          curr && data.snapshot.employees.some((e) => e.employeeId === curr)
            ? curr
            : data.snapshot.employees.find((e) => e.assignments.length > 0)?.employeeId ??
              data.snapshot.employees[0]?.employeeId ??
              "",
        );
        setBrandProcessId((curr) =>
          curr && data.snapshot.scopes.some((s) => s.brandProcessId === curr)
            ? curr
            : data.snapshot.scopes.find((s) => s.hasWorkingRule)?.brandProcessId ??
              data.snapshot.scopes[0]?.brandProcessId ??
              "",
        );
        setImpactBrandId((curr) => curr || data.snapshot.brands[0]?.brandId || "");
        setImpactHolidayDate((prev) => (prev.startsWith(monthStr) ? prev : `${monthStr}-15`));
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load simulator context.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  async function runSimulation(e: React.FormEvent) {
    e.preventDefault();
    if (!snapshot) return;
    setRunning(true);
    setError(null);

    let scenario: WhatIfScenarioInput;
    if (scenarioType === "EMPLOYEE_UNAVAILABLE") {
      scenario = {
        type: "EMPLOYEE_UNAVAILABLE",
        employeeId,
        startDate: unavailableWholeMonth ? undefined : startDate,
        endDate: unavailableWholeMonth ? undefined : endDate,
      };
    } else if (scenarioType === "EMPLOYEE_LEAVE") {
      scenario = {
        type: "EMPLOYEE_LEAVE",
        employeeId,
        startDate,
        endDate: isHalfDay ? startDate : endDate,
        leaveType,
        isHalfDay,
      };
    } else if (scenarioType === "ASSIGNMENT_CHANGE") {
      scenario = {
        type: "ASSIGNMENT_CHANGE",
        employeeId,
        brandProcessId,
        mode: assignmentMode,
        allocationPercentage: Number(allocationPercentage),
        role: assignmentRole,
      };
    } else {
      scenario = {
        type: "STAFFING_REQUIREMENT_CHANGE",
        brandProcessId,
        minStaffing: Number(minStaffing),
        maxStaffing: maxStaffing.trim() ? Number(maxStaffing) : null,
      };
    }

    try {
      const res = await apiRequest<{ result: WhatIfSimulationResult }>("/api/simulator", {
        method: "POST",
        body: JSON.stringify({
          year: snapshot.year,
          month: snapshot.month,
          scenario,
        }),
      });
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setRunning(false);
    }
  }

  async function runImpactAnalysis(e: React.FormEvent) {
    e.preventDefault();
    if (!snapshot) return;
    setImpactRunning(true);
    setError(null);

    let change: Record<string, unknown>;
    if (impactType === "EMPLOYEE_UNAVAILABLE") {
      change = {
        type: "EMPLOYEE_UNAVAILABLE",
        employeeId,
        startDate: unavailableWholeMonth ? undefined : startDate,
        endDate: unavailableWholeMonth ? undefined : endDate,
      };
    } else if (impactType === "EMPLOYEE_LEAVE") {
      change = {
        type: "EMPLOYEE_LEAVE",
        employeeId,
        startDate,
        endDate: isHalfDay ? startDate : endDate,
        leaveType,
        isHalfDay,
      };
    } else if (impactType === "WEEKLY_OFF_CHANGE") {
      change = {
        type: "WEEKLY_OFF_CHANGE",
        employeeId,
        daysOfWeek: impactWeekdays,
      };
    } else {
      change = {
        type: "HOLIDAY_ADDED",
        name: impactHolidayName,
        date: impactHolidayDate,
        scope: impactHolidayScope,
        brandId: impactHolidayScope === HolidayScope.BRAND ? impactBrandId : undefined,
        brandProcessId: impactHolidayScope === HolidayScope.BRAND_PROCESS ? brandProcessId : undefined,
        isMandatoryOff: true,
      };
    }

    try {
      const res = await apiRequest<{ result: AvailabilityImpactResult }>(
        "/api/change-management/impact",
        {
          method: "POST",
          body: JSON.stringify({
            year: snapshot.year,
            month: snapshot.month,
            change,
          }),
        },
      );
      setImpactResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impact analysis failed.");
    } finally {
      setImpactRunning(false);
    }
  }

  if (loading && !snapshot) {
    return <LoadingStateCard label="Loading What-If Simulator..." />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-cyan-700" />
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              What-If Simulator
            </h2>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Run non-destructive in-memory scheduling simulations against the deterministic engine before making any real database or roster changes.
          </p>
        </div>
        {snapshot && (
          <PeriodControls
            year={period?.year ?? snapshot.year}
            month={period?.month ?? snapshot.month}
            availablePeriods={availablePeriods}
            onChange={(y, m) => {
              setLoading(true);
              setResult(null);
              setPeriod({ year: y, month: m });
            }}
          />
        )}
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50/60 px-4 py-2.5 text-xs text-cyan-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-700" />
        <span>
          <strong>Non-destructive sandbox:</strong> Simulations clone rules and assignments in memory only. Existing drafts, Working Rules, assignments, and database records are never modified.
        </span>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <Tabs value={activeMode} onValueChange={(v) => setActiveMode(v as "what-if" | "impact")}>
        <TabsList className="bg-slate-100 p-1">
          <TabsTrigger value="what-if">What-If Simulator</TabsTrigger>
          <TabsTrigger value="impact">Availability Impact Analysis &amp; Backups</TabsTrigger>
        </TabsList>

        <TabsContent value="what-if" className="mt-4 space-y-5">
      {snapshot && (
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Configure Hypothetical Scenario — {snapshot.periodLabel}</CardTitle>
            <CardDescription>
              Test an employee becoming unavailable, taking leave, an assignment change, or a staffing requirement change.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={runSimulation} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sim-type">Scenario Type</Label>
                  <Select
                    value={scenarioType}
                    onValueChange={(v) => setScenarioType(v as WhatIfScenarioType)}
                  >
                    <SelectTrigger id="sim-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EMPLOYEE_UNAVAILABLE">Employee becomes unavailable</SelectItem>
                      <SelectItem value="EMPLOYEE_LEAVE">Employee takes leave</SelectItem>
                      <SelectItem value="ASSIGNMENT_CHANGE">Assignment changes</SelectItem>
                      <SelectItem value="STAFFING_REQUIREMENT_CHANGE">Staffing requirement changes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {scenarioType !== "STAFFING_REQUIREMENT_CHANGE" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="sim-employee">Employee</Label>
                    <Select value={employeeId} onValueChange={setEmployeeId}>
                      <SelectTrigger id="sim-employee">
                        <SelectValue placeholder="Choose employee" />
                      </SelectTrigger>
                      <SelectContent>
                        {snapshot.employees.map((emp) => (
                          <SelectItem key={emp.employeeId} value={emp.employeeId}>
                            {emp.employeeCode} — {emp.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {(scenarioType === "ASSIGNMENT_CHANGE" ||
                  scenarioType === "STAFFING_REQUIREMENT_CHANGE") && (
                  <div className="space-y-1.5">
                    <Label htmlFor="sim-scope">Brand–Process</Label>
                    <Select value={brandProcessId} onValueChange={setBrandProcessId}>
                      <SelectTrigger id="sim-scope">
                        <SelectValue placeholder="Choose scope" />
                      </SelectTrigger>
                      <SelectContent>
                        {snapshot.scopes.map((sc) => (
                          <SelectItem key={sc.brandProcessId} value={sc.brandProcessId}>
                            {sc.brandName} — {sc.processName}
                            {!sc.hasWorkingRule ? " (No rule)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {scenarioType === "EMPLOYEE_UNAVAILABLE" && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-unavail-scope">Duration</Label>
                      <Select
                        value={unavailableWholeMonth ? "month" : "range"}
                        onValueChange={(v) => setUnavailableWholeMonth(v === "month")}
                      >
                        <SelectTrigger id="sim-unavail-scope">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="range">Specific date range</SelectItem>
                          <SelectItem value="month">Entire month</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {!unavailableWholeMonth && (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="sim-start">From</Label>
                          <Input
                            id="sim-start"
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="sim-end">To</Label>
                          <Input
                            id="sim-end"
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                          />
                        </div>
                      </>
                    )}
                  </>
                )}

                {scenarioType === "EMPLOYEE_LEAVE" && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-leave-type">Leave Type</Label>
                      <Select
                        value={leaveType}
                        onValueChange={(v) => setLeaveType(v as LeaveType)}
                      >
                        <SelectTrigger id="sim-leave-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.values(LeaveType).map((lt) => (
                            <SelectItem key={lt} value={lt}>
                              {lt}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-leave-start">Start Date</Label>
                      <Input
                        id="sim-leave-start"
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-leave-end">End Date</Label>
                      <Input
                        id="sim-leave-end"
                        type="date"
                        disabled={isHalfDay}
                        value={isHalfDay ? startDate : endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-6">
                      <input
                        id="sim-half-day"
                        type="checkbox"
                        checked={isHalfDay}
                        onChange={(e) => setIsHalfDay(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <Label htmlFor="sim-half-day">Half-day leave</Label>
                    </div>
                  </>
                )}

                {scenarioType === "ASSIGNMENT_CHANGE" && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-asgn-mode">Change Action</Label>
                      <Select
                        value={assignmentMode}
                        onValueChange={(v) => setAssignmentMode(v as "ADD_OR_UPDATE" | "REMOVE")}
                      >
                        <SelectTrigger id="sim-asgn-mode">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ADD_OR_UPDATE">Add or update allocation</SelectItem>
                          <SelectItem value="REMOVE">Remove assignment</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {assignmentMode === "ADD_OR_UPDATE" && (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="sim-alloc">Allocation %</Label>
                          <Input
                            id="sim-alloc"
                            type="number"
                            min={1}
                            max={100}
                            value={allocationPercentage}
                            onChange={(e) => setAllocationPercentage(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="sim-role">Role</Label>
                          <Select
                            value={assignmentRole}
                            onValueChange={(v) => setAssignmentRole(v as AssignmentRole)}
                          >
                            <SelectTrigger id="sim-role">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.values(AssignmentRole).map((r) => (
                                <SelectItem key={r} value={r}>
                                  {r}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </>
                    )}
                  </>
                )}

                {scenarioType === "STAFFING_REQUIREMENT_CHANGE" && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-min-staff">Min Daily Staffing</Label>
                      <Input
                        id="sim-min-staff"
                        type="number"
                        min={1}
                        max={50}
                        value={minStaffing}
                        onChange={(e) => setMinStaffing(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-max-staff">Max Daily Staffing (optional)</Label>
                      <Input
                        id="sim-max-staff"
                        type="number"
                        min={1}
                        max={50}
                        placeholder="Unlimited"
                        value={maxStaffing}
                        onChange={(e) => setMaxStaffing(e.target.value)}
                      />
                    </div>
                  </>
                )}
              </div>

              <Button type="submit" disabled={running}>
                <Play className="mr-1.5 h-4 w-4" />
                {running ? "Running simulation..." : "Run What-If Simulation"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {result && (
        <div className="space-y-4">
          <Card className="border-cyan-200 bg-cyan-50/30 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Simulation Impact Summary</CardTitle>
              <CardDescription>{result.scenarioSummary}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <RosterMetricCard
                label="Coverage (Before → After)"
                value={`${result.baseline.coverageLabel} → ${result.simulated.coverageLabel}`}
                sublabel={`Covered: ${result.baseline.coveredSlots}/${result.baseline.requiredSlots} → ${result.simulated.coveredSlots}/${result.simulated.requiredSlots}`}
                icon={<FlaskConical className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Scheduled Shifts Delta"
                value={`${result.deltas.scheduledShifts >= 0 ? "+" : ""}${result.deltas.scheduledShifts}`}
                sublabel={`${result.baseline.scheduledShifts} → ${result.simulated.scheduledShifts} shifts`}
                icon={<FlaskConical className="h-4 w-4" />}
              />
              <RosterMetricCard
                label="Critical Conflicts Delta"
                value={`${result.deltas.criticalConflicts >= 0 ? "+" : ""}${result.deltas.criticalConflicts}`}
                sublabel={`${result.baseline.criticalConflicts} → ${result.simulated.criticalConflicts} critical`}
                icon={<AlertTriangle className="h-4 w-4" />}
                critical={result.simulated.criticalConflicts > result.baseline.criticalConflicts}
              />
              <RosterMetricCard
                label="New / Resolved Conflicts"
                value={`+${result.introducedConflicts.length} / -${result.resolvedConflicts.length}`}
                icon={<ShieldCheck className="h-4 w-4" />}
              />
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Affected Brand–Process Scopes</CardTitle>
              </CardHeader>
              <CardContent>
                {result.scopeImpacts.filter((s) => s.changed).length === 0 ? (
                  <EmptyStateBlock
                    title="No scope coverage or conflict changes"
                    description="This scenario had zero measurable impact on active scopes with configured Working Rules."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Brand — Process</TableHead>
                        <TableHead>Covered / Req</TableHead>
                        <TableHead>Coverage</TableHead>
                        <TableHead>Critical</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.scopeImpacts
                        .filter((s) => s.changed)
                        .map((s) => (
                          <TableRow key={s.brandProcessId}>
                            <TableCell className="text-xs font-medium">
                              {s.brandName} — {s.processName}
                            </TableCell>
                            <TableCell className="text-xs">
                              {s.baselineCoveredSlots}/{s.baselineRequiredSlots} →{" "}
                              {s.simulatedCoveredSlots}/{s.simulatedRequiredSlots}
                            </TableCell>
                            <TableCell className="text-xs">
                              {formatCoveragePercentage(s.baselineCoveragePercentage)} →{" "}
                              {formatCoveragePercentage(s.simulatedCoveragePercentage)}
                            </TableCell>
                            <TableCell className="text-xs">
                              {s.baselineCriticalConflicts} → {s.simulatedCriticalConflicts}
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
                <CardTitle className="text-sm">Employee Workload Impact</CardTitle>
              </CardHeader>
              <CardContent>
                {result.employeeImpacts.length === 0 ? (
                  <EmptyStateBlock
                    title="No employee hour changes"
                    description="No employee's scheduled shift hours changed in this scenario."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Shifts</TableHead>
                        <TableHead>Hours</TableHead>
                        <TableHead>Delta</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.employeeImpacts.map((emp) => (
                        <TableRow key={emp.employeeId}>
                          <TableCell className="text-xs font-medium">{emp.employeeName}</TableCell>
                          <TableCell className="text-xs">
                            {emp.baselineShifts} → {emp.simulatedShifts}
                          </TableCell>
                          <TableCell className="text-xs">
                            {emp.baselineHours}h → {emp.simulatedHours}h
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {emp.deltaHours >= 0 ? `+${emp.deltaHours}h` : `${emp.deltaHours}h`}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          {(result.introducedConflicts.length > 0 || result.resolvedConflicts.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-border bg-white shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">
                    Newly Introduced Conflicts ({result.introducedConflicts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-72 space-y-2 overflow-y-auto">
                  {result.introducedConflicts.map((c) => (
                    <div key={c.key} className="rounded-lg border border-red-200 bg-red-50/30 p-2.5 text-xs">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className={conflictSeverityClass(c.severity)}>
                          {c.severity}
                        </Badge>
                        <span className="font-medium">{c.brandName} — {c.processName}</span>
                        {c.date && <span className="text-muted-foreground">{c.date}</span>}
                      </div>
                      <p>{c.message}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="border-border bg-white shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">
                    Resolved Conflicts ({result.resolvedConflicts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-72 space-y-2 overflow-y-auto">
                  {result.resolvedConflicts.map((c) => (
                    <div key={c.key} className="rounded-lg border border-emerald-200 bg-emerald-50/30 p-2.5 text-xs">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                          RESOLVED
                        </Badge>
                        <span className="font-medium">{c.brandName} — {c.processName}</span>
                        {c.date && <span className="text-muted-foreground">{c.date}</span>}
                      </div>
                      <p>{c.message}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
        </TabsContent>

        <TabsContent value="impact" className="mt-4 space-y-5">
          {snapshot && (
            <Card className="border-border bg-white shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Availability Change Impact Analysis — {snapshot.periodLabel}</CardTitle>
                <CardDescription>
                  Identify affected brands, processes, employees, existing saved shifts, coverage gaps, and ranked backup candidates before applying availability changes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={runImpactAnalysis} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label>Change Type</Label>
                      <Select
                        value={impactType}
                        onValueChange={(v) =>
                          setImpactType(
                            v as "EMPLOYEE_UNAVAILABLE" | "EMPLOYEE_LEAVE" | "WEEKLY_OFF_CHANGE" | "HOLIDAY_ADDED",
                          )
                        }
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EMPLOYEE_UNAVAILABLE">Employee unavailability</SelectItem>
                          <SelectItem value="EMPLOYEE_LEAVE">Leave request impact</SelectItem>
                          <SelectItem value="WEEKLY_OFF_CHANGE">Weekly-off pattern change</SelectItem>
                          <SelectItem value="HOLIDAY_ADDED">New holiday added</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {impactType !== "HOLIDAY_ADDED" && (
                      <div className="space-y-1.5">
                        <Label>Employee</Label>
                        <Select value={employeeId} onValueChange={setEmployeeId}>
                          <SelectTrigger><SelectValue placeholder="Choose employee" /></SelectTrigger>
                          <SelectContent>
                            {snapshot.employees.map((emp) => (
                              <SelectItem key={emp.employeeId} value={emp.employeeId}>
                                {emp.employeeCode} — {emp.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {(impactType === "EMPLOYEE_UNAVAILABLE" || impactType === "EMPLOYEE_LEAVE") && (
                      <>
                        <div className="space-y-1.5">
                          <Label>Start Date</Label>
                          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>End Date</Label>
                          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                        </div>
                      </>
                    )}

                    {impactType === "WEEKLY_OFF_CHANGE" && (
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label>New Weekly Off Day(s)</Label>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {Object.values(DayOfWeek).map((day) => {
                            const checked = impactWeekdays.includes(day);
                            return (
                              <label key={day} className="flex cursor-pointer items-center gap-1 rounded border border-border px-2 py-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) setImpactWeekdays((p) => [...p, day]);
                                    else setImpactWeekdays((p) => p.filter((d) => d !== day));
                                  }}
                                />
                                {day.slice(0, 3)}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {impactType === "HOLIDAY_ADDED" && (
                      <>
                        <div className="space-y-1.5">
                          <Label>Holiday Name</Label>
                          <Input value={impactHolidayName} onChange={(e) => setImpactHolidayName(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Date</Label>
                          <Input type="date" value={impactHolidayDate} onChange={(e) => setImpactHolidayDate(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Scope</Label>
                          <Select value={impactHolidayScope} onValueChange={(v) => setImpactHolidayScope(v as HolidayScope)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value={HolidayScope.COMPANY_WIDE}>Company-wide</SelectItem>
                              <SelectItem value={HolidayScope.BRAND}>Specific Brand</SelectItem>
                              <SelectItem value={HolidayScope.BRAND_PROCESS}>Specific Brand–Process</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </>
                    )}
                  </div>
                  <Button type="submit" disabled={impactRunning}>
                    <Play className="mr-1.5 h-4 w-4" />
                    {impactRunning ? "Analyzing impact..." : "Analyze Availability Impact"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {impactResult && (
            <div className="space-y-4">
              <Card className="border-cyan-200 bg-cyan-50/30 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Before vs After Availability Impact</CardTitle>
                  <CardDescription>{impactResult.changeSummary}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <RosterMetricCard
                    label="Coverage (Before → After)"
                    value={`${impactResult.before.coverageLabel} → ${impactResult.after.coverageLabel}`}
                    sublabel={`${impactResult.before.coveredSlots}/${impactResult.before.requiredSlots} → ${impactResult.after.coveredSlots}/${impactResult.after.requiredSlots} slots`}
                    icon={<FlaskConical className="h-4 w-4" />}
                  />
                  <RosterMetricCard
                    label="Affected Brands / Processes"
                    value={`${impactResult.affectedBrands.length} / ${impactResult.affectedProcesses.length}`}
                    sublabel={impactResult.affectedBrands.map((b) => b.brandName).join(", ") || "None"}
                    icon={<FlaskConical className="h-4 w-4" />}
                  />
                  <RosterMetricCard
                    label="Broken Saved Shifts"
                    value={impactResult.affectedSavedShifts.length}
                    sublabel="In existing rosters"
                    icon={<AlertTriangle className="h-4 w-4" />}
                    critical={impactResult.affectedSavedShifts.length > 0}
                  />
                  <RosterMetricCard
                    label="New Coverage Gaps"
                    value={impactResult.coverageGaps.length}
                    sublabel={`${impactResult.affectedEmployees.length} affected employee(s)`}
                    icon={<ShieldCheck className="h-4 w-4" />}
                    critical={impactResult.coverageGaps.length > 0}
                  />
                </CardContent>
              </Card>

              {impactResult.affectedSavedShifts.length > 0 && (
                <Card className="border-border bg-white shadow-xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">Affected Saved Shifts ({impactResult.affectedSavedShifts.length})</CardTitle>
                    <CardDescription>Existing scheduled shifts in saved drafts/rosters that become invalid under this change.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Brand — Process</TableHead>
                          <TableHead>Employee</TableHead>
                          <TableHead>Roster</TableHead>
                          <TableHead>Impact Reason</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {impactResult.affectedSavedShifts.map((sh) => (
                          <TableRow key={sh.entryId}>
                            <TableCell className="text-xs font-medium">{sh.shiftDate}</TableCell>
                            <TableCell className="text-xs">{sh.brandName} — {sh.processName}</TableCell>
                            <TableCell className="text-xs">{sh.employeeName}</TableCell>
                            <TableCell className="text-xs">{sh.rosterStatus}</TableCell>
                            <TableCell className="text-xs text-red-700">{sh.impactReason}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              <Card className="border-border bg-white shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Coverage Gaps &amp; Ranked Backup Suggestions ({impactResult.coverageGaps.length})</CardTitle>
                </CardHeader>
                <CardContent>
                  {impactResult.coverageGaps.length === 0 ? (
                    <EmptyStateBlock
                      title="No uncovered gaps introduced"
                      description="Existing backup capacity absorbs this availability change without uncovered slots."
                    />
                  ) : (
                    <div className="space-y-3">
                      {impactResult.coverageGaps.slice(0, 15).map((gap, idx) => (
                        <div key={`${gap.brandProcessId}-${gap.date}-${idx}`} className="rounded-lg border border-border p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {gap.date} · {gap.brandName} — {gap.processName}
                            </span>
                            <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
                              Shortfall: {gap.shortfall} ({gap.afterScheduled}/{gap.requiredStaff} staff)
                            </Badge>
                          </div>
                          <div className="mt-2 space-y-1">
                            {gap.backupSuggestions.length === 0 ? (
                              <p className="text-muted-foreground">No assigned backup candidates available in this scope.</p>
                            ) : (
                              gap.backupSuggestions.slice(0, 3).map((b) => (
                                <p key={b.employeeId} className={b.eligible ? "text-emerald-800" : "text-slate-600"}>
                                  {b.rank ? `#${b.rank} ` : ""}{b.employeeName} ({b.employeeCode}): {b.summary}
                                </p>
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
