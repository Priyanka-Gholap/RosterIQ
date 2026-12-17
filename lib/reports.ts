import { buildCsv } from "@/lib/csv";
import { formatCoveragePercentage } from "@/lib/coverage";
import type {
  EmployeeMonthlySummary,
  GroupedConflictItem,
  MonthlyOperationalSnapshot,
  OperationalConflictItem,
  ScopeMonthlySummary,
} from "@/lib/roster-analytics";

export interface ReportFilterOptions {
  brandId?: string;
  processId?: string;
  podId?: string;
  employeeId?: string;
  rosterStatus?: string;
}

export interface MonthlyCoverageReportRow {
  brandProcessId: string;
  brandName: string;
  processName: string;
  staffingMode: string;
  rosterStatus: string;
  hasWorkingRule: boolean;
  requiredShifts: number;
  scheduledShifts: number;
  coveredShifts: number;
  uncoveredShifts: number;
  coveragePercentage: number | null;
  coverageLabel: string;
}

export interface EmployeeWorkloadReportRow {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  podName: string;
  employmentType: string;
  assignedScopesCount: number;
  isMultiBrand: boolean;
  totalAllocationPercentage: number;
  weeklyCapacityHours: number;
  scheduledShifts: number;
  scheduledHours: number;
  averageWeeklyHours: number;
  allocationUtilizationPercentage: number | null;
  capacityUtilizationPercentage: number | null;
  workloadBand: "Unassigned / Idle" | "Under-utilized" | "Balanced" | "High Utilization" | "Over-allocated";
}

export interface ConflictReportRow {
  groupKey: string;
  severity: string;
  category: string;
  type: string;
  brandName: string;
  processName: string;
  podNames: string;
  employeeName: string;
  occurrences: number;
  dateRange: string;
  message: string;
  correctiveAction: string;
}

export interface BrandProcessReportRow {
  brandProcessId: string;
  brandName: string;
  processName: string;
  staffingMode: string;
  timezone: string;
  headcountRequirement: string;
  minDailyStaffing: string;
  assignedEmployeesCount: number;
  assignedEmployeesList: string;
  operatingDays: number;
  missingRuleDays: number;
  coveredDays: number;
  uncoveredDays: number;
  schedulingGapsSlots: number;
  coverageLabel: string;
  criticalConflicts: number;
}

export function filterSnapshotScopes(
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions,
): ScopeMonthlySummary[] {
  return snapshot.scopes.filter((sc) => {
    if (filters.brandId && filters.brandId !== "all" && sc.brandId !== filters.brandId) return false;
    if (filters.processId && filters.processId !== "all" && sc.processId !== filters.processId) return false;
    if (filters.podId && filters.podId !== "all" && !sc.podIds.includes(filters.podId)) return false;
    if (
      filters.employeeId &&
      filters.employeeId !== "all" &&
      !sc.assignedEmployees.some((e) => e.employeeId === filters.employeeId)
    ) {
      return false;
    }
    if (
      filters.rosterStatus &&
      filters.rosterStatus !== "all" &&
      sc.rosterStatus !== filters.rosterStatus
    ) {
      return false;
    }
    return true;
  });
}

export function buildMonthlyCoverageReport(
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions = {},
): {
  rows: MonthlyCoverageReportRow[];
  totals: {
    requiredShifts: number;
    scheduledShifts: number;
    coveredShifts: number;
    uncoveredShifts: number;
    coveragePercentage: number | null;
    coverageLabel: string;
  };
} {
  const scopes = filterSnapshotScopes(snapshot, filters);
  const rows: MonthlyCoverageReportRow[] = scopes.map((sc) => ({
    brandProcessId: sc.brandProcessId,
    brandName: sc.brandName,
    processName: sc.processName,
    staffingMode: sc.staffingMode,
    rosterStatus: sc.rosterStatus,
    hasWorkingRule: sc.hasWorkingRule,
    requiredShifts: sc.requiredSlots,
    scheduledShifts: sc.scheduledShifts,
    coveredShifts: sc.coveredSlots,
    uncoveredShifts: sc.uncoveredSlots,
    coveragePercentage: sc.coveragePercentage,
    coverageLabel: formatCoveragePercentage(sc.coveragePercentage),
  }));

  const requiredShifts = rows.reduce((s, r) => s + r.requiredShifts, 0);
  const scheduledShifts = rows.reduce((s, r) => s + r.scheduledShifts, 0);
  const coveredShifts = rows.reduce((s, r) => s + r.coveredShifts, 0);
  const uncoveredShifts = rows.reduce((s, r) => s + r.uncoveredShifts, 0);
  const coveragePercentage =
    requiredShifts === 0 ? null : Math.round((coveredShifts * 100) / requiredShifts);

  return {
    rows,
    totals: {
      requiredShifts,
      scheduledShifts,
      coveredShifts,
      uncoveredShifts,
      coveragePercentage,
      coverageLabel: formatCoveragePercentage(coveragePercentage),
    },
  };
}

function classifyWorkloadBand(emp: EmployeeMonthlySummary): EmployeeWorkloadReportRow["workloadBand"] {
  if (emp.totalActiveAllocationPercentage > 100) return "Over-allocated";
  if (emp.assignments.length === 0 || (emp.totalScheduledHours === 0 && emp.totalActiveAllocationPercentage === 0)) {
    return "Unassigned / Idle";
  }
  const util = emp.capacityUtilizationPercentage ?? 0;
  if (util >= 85) return "High Utilization";
  if (util >= 40) return "Balanced";
  return "Under-utilized";
}

export function buildEmployeeWorkloadReport(
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions = {},
): EmployeeWorkloadReportRow[] {
  return snapshot.employees
    .filter((emp) => {
      if (filters.podId && filters.podId !== "all" && emp.podId !== filters.podId) return false;
      if (filters.employeeId && filters.employeeId !== "all" && emp.employeeId !== filters.employeeId) return false;
      if (
        filters.brandId &&
        filters.brandId !== "all" &&
        !emp.assignments.some((a) => a.brandId === filters.brandId)
      ) {
        return false;
      }
      if (
        filters.processId &&
        filters.processId !== "all" &&
        !emp.assignments.some((a) => a.processId === filters.processId)
      ) {
        return false;
      }
      return true;
    })
    .map((emp) => {
      const weeksCount = Math.max(1, emp.weeklyWorkload.length);
      const averageWeeklyHours = Number((emp.totalScheduledHours / weeksCount).toFixed(2));
      return {
        employeeId: emp.employeeId,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        podName: emp.podName ?? "Unassigned",
        employmentType: emp.employmentType,
        assignedScopesCount: emp.assignments.filter((a) => a.status === "ACTIVE").length,
        isMultiBrand: emp.isMultiBrand,
        totalAllocationPercentage: emp.totalActiveAllocationPercentage,
        weeklyCapacityHours: emp.weeklyCapacityHours,
        scheduledShifts: emp.totalScheduledShifts,
        scheduledHours: emp.totalScheduledHours,
        averageWeeklyHours,
        allocationUtilizationPercentage: emp.allocationUtilizationPercentage,
        capacityUtilizationPercentage: emp.capacityUtilizationPercentage,
        workloadBand: classifyWorkloadBand(emp),
      };
    });
}

export function filterConflicts(
  conflicts: OperationalConflictItem[],
  filters: ReportFilterOptions & { severity?: string; category?: string },
): OperationalConflictItem[] {
  return conflicts.filter((c) => {
    if (filters.severity && filters.severity !== "all" && c.severity !== filters.severity) return false;
    if (filters.category && filters.category !== "all" && c.category !== filters.category) return false;
    if (filters.brandId && filters.brandId !== "all" && c.brandId !== filters.brandId) return false;
    if (filters.processId && filters.processId !== "all" && c.processId !== filters.processId) return false;
    if (filters.podId && filters.podId !== "all" && !c.podIds.includes(filters.podId)) return false;
    if (filters.employeeId && filters.employeeId !== "all" && c.employeeId !== filters.employeeId) return false;
    if (filters.rosterStatus && filters.rosterStatus !== "all" && c.rosterStatus !== filters.rosterStatus) return false;
    return true;
  });
}

export function filterGroupedConflicts(
  grouped: GroupedConflictItem[],
  filters: ReportFilterOptions & { severity?: string; category?: string },
): GroupedConflictItem[] {
  return grouped.filter((c) => {
    if (filters.severity && filters.severity !== "all" && c.severity !== filters.severity) return false;
    if (filters.category && filters.category !== "all" && c.category !== filters.category) return false;
    if (filters.brandId && filters.brandId !== "all" && c.brandId !== filters.brandId) return false;
    if (filters.processId && filters.processId !== "all" && c.processId !== filters.processId) return false;
    if (filters.podId && filters.podId !== "all" && !c.podIds.includes(filters.podId)) return false;
    if (filters.employeeId && filters.employeeId !== "all" && c.employeeId !== filters.employeeId) return false;
    if (filters.rosterStatus && filters.rosterStatus !== "all" && c.rosterStatus !== filters.rosterStatus) return false;
    return true;
  });
}

export function buildConflictReport(
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions = {},
): {
  rows: ConflictReportRow[];
  summary: {
    rawTotal: number;
    groupedTotal: number;
    criticalRaw: number;
    warningRaw: number;
    infoRaw: number;
    byCategory: Record<string, number>;
  };
} {
  const rawFiltered = filterConflicts(snapshot.conflicts, filters);
  const groupedFiltered = filterGroupedConflicts(snapshot.groupedConflicts, filters);

  const byCategory: Record<string, number> = {};
  for (const c of rawFiltered) {
    byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;
  }

  return {
    rows: groupedFiltered.map((g) => ({
      groupKey: g.groupKey,
      severity: g.severity,
      category: g.category,
      type: g.type,
      brandName: g.brandName,
      processName: g.processName,
      podNames: g.podNames.join(", ") || "—",
      employeeName: g.employeeName ? `${g.employeeName} (${g.employeeCode ?? ""})` : "Scope-wide",
      occurrences: g.occurrences,
      dateRange: g.dateRangeLabel,
      message: g.summaryMessage,
      correctiveAction: g.correctiveAction,
    })),
    summary: {
      rawTotal: rawFiltered.length,
      groupedTotal: groupedFiltered.length,
      criticalRaw: rawFiltered.filter((c) => c.severity === "CRITICAL").length,
      warningRaw: rawFiltered.filter((c) => c.severity === "WARNING").length,
      infoRaw: rawFiltered.filter((c) => c.severity === "INFO").length,
      byCategory,
    },
  };
}

export function buildBrandProcessReport(
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions = {},
): BrandProcessReportRow[] {
  return filterSnapshotScopes(snapshot, filters).map((sc) => {
    const rule = sc.workingRules[0];
    return {
      brandProcessId: sc.brandProcessId,
      brandName: sc.brandName,
      processName: sc.processName,
      staffingMode: sc.staffingMode,
      timezone: sc.timezone,
      headcountRequirement: `${sc.minHeadcount}–${sc.maxHeadcount ?? "∞"}`,
      minDailyStaffing: rule ? String(rule.minStaffing) : "Missing rule",
      assignedEmployeesCount: sc.assignedEmployees.length,
      assignedEmployeesList:
        sc.assignedEmployees
          .map((e) => `${e.employeeName} (${e.allocationPercentage}%)`)
          .join("; ") || "None",
      operatingDays: sc.operatingDays,
      missingRuleDays: sc.missingRuleDays,
      coveredDays: sc.coveredDays,
      uncoveredDays: sc.uncoveredDays,
      schedulingGapsSlots: sc.uncoveredSlots,
      coverageLabel: formatCoveragePercentage(sc.coveragePercentage),
      criticalConflicts: sc.criticalConflicts,
    };
  });
}

export function coverageReportToCsv(rows: MonthlyCoverageReportRow[]): string {
  return buildCsv(
    [
      "Brand",
      "Process",
      "Staffing Mode",
      "Roster Status",
      "Working Rule Configured",
      "Required Shifts",
      "Scheduled Shifts",
      "Covered Shifts",
      "Uncovered Shifts",
      "Coverage",
    ],
    rows.map((r) => [
      r.brandName,
      r.processName,
      r.staffingMode,
      r.rosterStatus,
      r.hasWorkingRule ? "Yes" : "Missing",
      r.requiredShifts,
      r.scheduledShifts,
      r.coveredShifts,
      r.uncoveredShifts,
      r.coverageLabel,
    ]),
  );
}

export function workloadReportToCsv(rows: EmployeeWorkloadReportRow[]): string {
  return buildCsv(
    [
      "Employee Code",
      "Employee Name",
      "Pod",
      "Employment Type",
      "Active Scopes",
      "Multi-Brand",
      "Total Allocation %",
      "Weekly Capacity (h)",
      "Scheduled Shifts",
      "Scheduled Hours",
      "Avg Weekly Hours",
      "Allocation Utilization %",
      "Capacity Utilization %",
      "Workload Distribution",
    ],
    rows.map((r) => [
      r.employeeCode,
      r.employeeName,
      r.podName,
      r.employmentType,
      r.assignedScopesCount,
      r.isMultiBrand ? "Yes" : "No",
      r.totalAllocationPercentage,
      r.weeklyCapacityHours,
      r.scheduledShifts,
      r.scheduledHours,
      r.averageWeeklyHours,
      r.allocationUtilizationPercentage ?? "N/A",
      r.capacityUtilizationPercentage ?? "N/A",
      r.workloadBand,
    ]),
  );
}

export function conflictReportToCsv(rows: ConflictReportRow[]): string {
  return buildCsv(
    [
      "Severity",
      "Category",
      "Conflict Type",
      "Brand",
      "Process",
      "Pod(s)",
      "Employee",
      "Occurrences",
      "Date Range",
      "Explanation",
      "Corrective Action",
    ],
    rows.map((r) => [
      r.severity,
      r.category,
      r.type,
      r.brandName,
      r.processName,
      r.podNames,
      r.employeeName,
      r.occurrences,
      r.dateRange,
      r.message,
      r.correctiveAction,
    ]),
  );
}

export function brandProcessReportToCsv(rows: BrandProcessReportRow[]): string {
  return buildCsv(
    [
      "Brand",
      "Process",
      "Staffing Mode",
      "Timezone",
      "Headcount Requirement",
      "Daily Min Staffing",
      "Assigned Count",
      "Assigned Employees",
      "Operating Days",
      "Missing Rule Days",
      "Covered Days",
      "Uncovered Days",
      "Scheduling Gaps (Slots)",
      "Coverage",
      "Critical Conflicts",
    ],
    rows.map((r) => [
      r.brandName,
      r.processName,
      r.staffingMode,
      r.timezone,
      r.headcountRequirement,
      r.minDailyStaffing,
      r.assignedEmployeesCount,
      r.assignedEmployeesList,
      r.operatingDays,
      r.missingRuleDays,
      r.coveredDays,
      r.uncoveredDays,
      r.schedulingGapsSlots,
      r.coverageLabel,
      r.criticalConflicts,
    ]),
  );
}
