import ExcelJS from "exceljs";
import { formatCoveragePercentage } from "@/lib/coverage";
import {
  buildBrandProcessReport,
  buildConflictReport,
  buildEmployeeWorkloadReport,
  buildMonthlyCoverageReport,
  type ReportFilterOptions,
} from "@/lib/reports";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import type { RosterDetailDTO } from "@/services/roster.service";

export type ReportExportType =
  | "all"
  | "coverage"
  | "workload"
  | "conflicts"
  | "brand-process";

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0E7490" },
  };
  row.alignment = { vertical: "middle", horizontal: "left" };
  row.height = 22;
}

function styleTotalsRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FF0F172A" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
  };
}

function autoFitColumns(sheet: ExcelJS.Worksheet, minWidth = 12, maxWidth = 44) {
  sheet.columns.forEach((col) => {
    let maxLen = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const val = cell.value === null || cell.value === undefined ? "" : String(cell.value);
      maxLen = Math.max(maxLen, Math.min(maxWidth, val.length + 3));
    });
    col.width = maxLen;
  });
}

function addCoverageSheet(
  workbook: ExcelJS.Workbook,
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions,
) {
  const report = buildMonthlyCoverageReport(snapshot, filters);
  const sheet = workbook.addWorksheet("Monthly Coverage");
  const header = sheet.addRow([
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
  ]);
  styleHeaderRow(header);

  for (const r of report.rows) {
    sheet.addRow([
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
    ]);
  }

  const totalRow = sheet.addRow([
    "TOTAL",
    `${report.rows.length} scope(s)`,
    "",
    "",
    "",
    report.totals.requiredShifts,
    report.totals.scheduledShifts,
    report.totals.coveredShifts,
    report.totals.uncoveredShifts,
    report.totals.coverageLabel,
  ]);
  styleTotalsRow(totalRow);
  autoFitColumns(sheet);
}

function addWorkloadSheet(
  workbook: ExcelJS.Workbook,
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions,
) {
  const rows = buildEmployeeWorkloadReport(snapshot, filters);
  const sheet = workbook.addWorksheet("Employee Workload");
  const header = sheet.addRow([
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
  ]);
  styleHeaderRow(header);

  for (const r of rows) {
    sheet.addRow([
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
    ]);
  }

  const totalShifts = rows.reduce((s, r) => s + r.scheduledShifts, 0);
  const totalHours = Number(rows.reduce((s, r) => s + r.scheduledHours, 0).toFixed(2));
  const totalCap = Number(rows.reduce((s, r) => s + r.weeklyCapacityHours, 0).toFixed(2));
  const totalRow = sheet.addRow([
    "TOTAL",
    `${rows.length} employee(s)`,
    "",
    "",
    "",
    "",
    "",
    totalCap,
    totalShifts,
    totalHours,
    "",
    "",
    "",
    "",
  ]);
  styleTotalsRow(totalRow);
  autoFitColumns(sheet);
}

function addConflictsSheet(
  workbook: ExcelJS.Workbook,
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions,
) {
  const report = buildConflictReport(snapshot, filters);
  const sheet = workbook.addWorksheet("Conflicts");
  const header = sheet.addRow([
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
  ]);
  styleHeaderRow(header);

  for (const r of report.rows) {
    sheet.addRow([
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
    ]);
  }

  const totalRow = sheet.addRow([
    "SUMMARY",
    `${report.summary.groupedTotal} group(s)`,
    `Critical: ${report.summary.criticalRaw} | Warn: ${report.summary.warningRaw} | Info: ${report.summary.infoRaw}`,
    "",
    "",
    "",
    "",
    report.summary.rawTotal,
    "",
    "",
    "",
  ]);
  styleTotalsRow(totalRow);
  autoFitColumns(sheet);
}

function addBrandProcessSheet(
  workbook: ExcelJS.Workbook,
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions,
) {
  const rows = buildBrandProcessReport(snapshot, filters);
  const sheet = workbook.addWorksheet("Brand & Process");
  const header = sheet.addRow([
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
  ]);
  styleHeaderRow(header);

  for (const r of rows) {
    sheet.addRow([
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
    ]);
  }

  const totalRow = sheet.addRow([
    "TOTAL",
    `${rows.length} scope(s)`,
    "",
    "",
    "",
    "",
    "",
    "",
    rows.reduce((s, r) => s + r.operatingDays, 0),
    rows.reduce((s, r) => s + r.missingRuleDays, 0),
    rows.reduce((s, r) => s + r.coveredDays, 0),
    rows.reduce((s, r) => s + r.uncoveredDays, 0),
    rows.reduce((s, r) => s + r.schedulingGapsSlots, 0),
    "",
    rows.reduce((s, r) => s + r.criticalConflicts, 0),
  ]);
  styleTotalsRow(totalRow);
  autoFitColumns(sheet);
}

export async function buildReportsWorkbookBuffer(
  snapshot: MonthlyOperationalSnapshot,
  filters: ReportFilterOptions,
  type: ReportExportType = "all",
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RosterIQ";
  workbook.created = new Date();

  if (type === "all") {
    const summary = workbook.addWorksheet("Executive Summary");
    const h = summary.addRow(["RosterIQ Operational Report", snapshot.periodLabel]);
    styleHeaderRow(h);
    summary.addRow(["Active Scopes", snapshot.totals.totalScopes]);
    summary.addRow(["Active Employees (Assigned in Period)", `${snapshot.totals.totalEmployees} (${snapshot.totals.activeAssignedEmployees})`]);
    summary.addRow(["Required Shift Slots", snapshot.totals.requiredSlots]);
    summary.addRow(["Scheduled Shifts", snapshot.totals.totalScheduledShifts]);
    summary.addRow(["Covered Slots", snapshot.totals.coveredSlots]);
    summary.addRow(["Uncovered Slots", snapshot.totals.uncoveredSlots]);
    summary.addRow(["Overall Coverage", snapshot.totals.coverageLabel]);
    summary.addRow(["Missing Working Rule Scopes", snapshot.totals.missingRuleScopes]);
    summary.addRow(["Critical Conflicts", snapshot.totals.criticalConflicts]);
    summary.addRow(["Warning Conflicts", snapshot.totals.warningConflicts]);
    summary.addRow(["Draft / Under Review / Published", `${snapshot.totals.rosterStatusCounts.DRAFT} / ${snapshot.totals.rosterStatusCounts.UNDER_REVIEW} / ${snapshot.totals.rosterStatusCounts.PUBLISHED}`]);
    autoFitColumns(summary, 20, 48);

    addCoverageSheet(workbook, snapshot, filters);
    addWorkloadSheet(workbook, snapshot, filters);
    addConflictsSheet(workbook, snapshot, filters);
    addBrandProcessSheet(workbook, snapshot, filters);
  } else if (type === "coverage") {
    addCoverageSheet(workbook, snapshot, filters);
  } else if (type === "workload") {
    addWorkloadSheet(workbook, snapshot, filters);
  } else if (type === "conflicts") {
    addConflictsSheet(workbook, snapshot, filters);
  } else if (type === "brand-process") {
    addBrandProcessSheet(workbook, snapshot, filters);
  }

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function buildRosterDetailWorkbookBuffer(
  detail: RosterDetailDTO,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RosterIQ";
  workbook.created = new Date();

  const tz = detail.scope?.timezone ?? "UTC";
  const formatClock = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: tz,
      }).format(new Date(iso));
    } catch {
      return iso.slice(11, 16);
    }
  };

  // Sheet 1: Schedule
  const sched = workbook.addWorksheet("Schedule");
  styleHeaderRow(
    sched.addRow([
      "Employee Code",
      "Employee Name",
      "Pod",
      "Brand",
      "Process",
      "Shift Date",
      "Start Time",
      "End Time",
      "Timezone",
      "Status",
      "Manual Override",
      "Notes",
    ]),
  );
  for (const e of detail.entries) {
    sched.addRow([
      e.employeeCode,
      e.employeeName,
      e.podName ?? "—",
      e.brandName,
      e.processName,
      e.shiftDate,
      e.entryStatus === "SCHEDULED" ? formatClock(e.shiftStart) : "—",
      e.entryStatus === "SCHEDULED" ? formatClock(e.shiftEnd) : "—",
      tz,
      e.entryStatus,
      e.isOverride ? "Yes" : "No",
      e.notes ?? "",
    ]);
  }
  autoFitColumns(sched);

  // Sheet 2: Daily Coverage
  const cov = workbook.addWorksheet("Daily Coverage");
  styleHeaderRow(
    cov.addRow([
      "Date",
      "Day",
      "Day Status",
      "Operating Window",
      "Holiday",
      "Required Staff",
      "Scheduled Staff",
      "Covered",
    ]),
  );
  for (const d of detail.analysis.days) {
    cov.addRow([
      d.date,
      d.dayLabel,
      d.dayStatus,
      d.startTime && d.endTime ? `${d.startTime}–${d.endTime}` : "—",
      d.holidayName ?? "",
      d.requiredStaff,
      d.scheduledStaff,
      d.operating ? (d.covered ? "Yes" : "No") : "N/A",
    ]);
  }
  styleTotalsRow(
    cov.addRow([
      "TOTAL",
      `${detail.analysis.workingDays} operating days`,
      "",
      "",
      "",
      detail.analysis.requiredSlots,
      detail.analysis.totalScheduledShifts,
      formatCoveragePercentage(detail.analysis.coveragePercentage),
    ]),
  );
  autoFitColumns(cov);

  // Sheet 3: Conflicts
  const conf = workbook.addWorksheet("Conflicts");
  styleHeaderRow(
    conf.addRow(["Severity", "Type", "Date", "Employee", "Message", "Corrective Action"]),
  );
  for (const c of detail.analysis.conflicts) {
    conf.addRow([
      c.severity,
      c.type,
      c.date ?? "Period",
      c.employeeName ? `${c.employeeName} (${c.employeeCode ?? ""})` : "Scope-wide",
      c.message,
      c.correctiveAction,
    ]);
  }
  autoFitColumns(conf);

  // Sheet 4: Audit History
  const hist = workbook.addWorksheet("Audit History");
  styleHeaderRow(
    hist.addRow(["Timestamp", "Change Type", "Field", "Actor", "Reason", "Previous", "Updated"]),
  );
  for (const l of detail.changeLogs) {
    hist.addRow([
      l.changedAt,
      l.changeType,
      l.fieldChanged ?? "",
      l.actorName ?? "System",
      l.reason,
      l.previousValue ? JSON.stringify(l.previousValue) : "",
      l.updatedValue ? JSON.stringify(l.updatedValue) : "",
    ]);
  }
  autoFitColumns(hist);

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}
