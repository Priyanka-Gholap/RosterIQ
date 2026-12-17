import {
  AssignmentRole,
  AssignmentStatus,
  DayOfWeek,
  EmploymentType,
  HolidayScope,
  LeaveType,
  RequestStatus,
  RosterEntryStatus,
  RosterStatus,
  StaffingMode,
} from "@/generated/prisma/client";
import {
  analyzeRosterEntries,
  dailyWorkingHoursForDate,
  formatCoveragePercentage,
  rosterDateString,
  weeklyOffAppliesOnDate,
  type RosterAnalysis,
  type RosterConflict,
  type RosterConflictSeverity,
  type RosterConflictType,
  type RosterDaySummary,
  type RosterEngineInput,
  type RosterEntryDraft,
  type RosterExistingEntry,
  type RosterHoliday,
  type RosterLeave,
  type RosterWeeklyOffPattern,
  type RosterWorkingRule,
} from "@/lib/roster-engine";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type ConflictCategory =
  | "Configuration"
  | "Staffing & Coverage"
  | "Capacity & Allocation"
  | "Shift Timing & Rest"
  | "Availability & Leave"
  | "Assignment & Eligibility";

export interface AnalyticsPodSource {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  lead: {
    id: string;
    employeeCode: string;
    name: string;
  } | null;
}

export interface AnalyticsEmployeeSource {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  employmentType: EmploymentType;
  isActive: boolean;
  joiningDate: Date | null;
  exitDate: Date | null;
  timezone: string;
  weeklyCapacityHours: number;
  podId: string | null;
  podName: string | null;
  podCode: string | null;
}

export interface AnalyticsScopeSource {
  engineInput: RosterEngineInput;
  brandCode: string | null;
  brandDescription: string | null;
  processCode: string | null;
  processDescription: string | null;
  roster: {
    id: string;
    version: number;
    status: RosterStatus;
    title: string | null;
    entries: Array<
      RosterEntryDraft & {
        id: string;
      }
    >;
  } | null;
}

export interface OperationalConflictItem extends RosterConflict {
  brandId: string;
  processId: string;
  rosterId: string | null;
  rosterStatus: RosterStatus | "NOT_GENERATED";
  category: ConflictCategory;
  podIds: string[];
  podNames: string[];
}

export interface GroupedConflictItem {
  groupKey: string;
  type: RosterConflictType;
  category: ConflictCategory;
  severity: RosterConflictSeverity;
  brandProcessId: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  rosterId: string | null;
  rosterStatus: RosterStatus | "NOT_GENERATED";
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  podIds: string[];
  podNames: string[];
  occurrences: number;
  dates: string[];
  dateRangeLabel: string;
  summaryMessage: string;
  correctiveAction: string;
}

export interface WorkingRuleSummaryItem {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  workStartTime: string;
  workEndTime: string;
  crossesMidnight: boolean;
  dailyWorkingHours: number;
  minStaffing: number;
  maxStaffing: number | null;
  operatesOnSundays: boolean;
  operatesOnPublicHolidays: boolean;
  maxConsecutiveWorkDays: number;
  minRestHoursBetweenShift: number;
  operatingDays: Array<{
    dayOfWeek: DayOfWeek;
    isOperating: boolean;
    minStaffingOverride: number | null;
  }>;
}

export interface AssignedEmployeeSummary {
  assignmentId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  podId: string | null;
  podName: string | null;
  role: AssignmentRole;
  status: AssignmentStatus;
  allocationPercentage: number;
  weeklyCapacityHours: number;
  isActive: boolean;
}

export interface ScopeMonthlySummary {
  brandProcessId: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: string;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
  rosterId: string | null;
  rosterVersion: number | null;
  rosterStatus: RosterStatus | "NOT_GENERATED";
  hasWorkingRule: boolean;
  workingRules: WorkingRuleSummaryItem[];
  totalEmployees: number;
  assignedEmployees: AssignedEmployeeSummary[];
  podIds: string[];
  podNames: string[];
  operatingDays: number;
  coveredDays: number;
  uncoveredDays: number;
  missingRuleDays: number;
  holidayDays: number;
  closedDays: number;
  requiredSlots: number;
  coveredSlots: number;
  uncoveredSlots: number;
  scheduledShifts: number;
  coveragePercentage: number | null;
  criticalConflicts: number;
  warningConflicts: number;
  infoConflicts: number;
  totalConflicts: number;
  days: RosterDaySummary[];
}

export interface PodMemberRosterSummary {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  employmentType: EmploymentType;
  isActive: boolean;
  isLead: boolean;
  weeklyCapacityHours: number;
  totalActiveAllocationPercentage: number;
  assignments: Array<{
    brandProcessId: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    role: AssignmentRole;
    allocationPercentage: number;
  }>;
  scheduledShifts: number;
  scheduledHours: number;
  weeklyOffDays: number;
  approvedLeaveDays: number;
  compOffDays: number;
  capacityUtilizationPercentage: number | null;
  conflictCount: number;
  criticalConflictCount: number;
  hasSchedulingProblem: boolean;
}

export interface PodMonthlySummary {
  podId: string | null;
  podCode: string | null;
  podName: string;
  description: string | null;
  isActive: boolean;
  lead: {
    id: string;
    employeeCode: string;
    name: string;
  } | null;
  memberCount: number;
  activeMemberCount: number;
  totalScheduledShifts: number;
  totalScheduledHours: number;
  coverageGapsCount: number;
  affectedScopes: Array<{
    brandProcessId: string;
    brandName: string;
    processName: string;
    requiredSlots: number;
    coveredSlots: number;
    uncoveredSlots: number;
    coveragePercentage: number | null;
    rosterId: string | null;
  }>;
  members: PodMemberRosterSummary[];
  conflicts: OperationalConflictItem[];
  criticalConflictCount: number;
  warningConflictCount: number;
}

export interface BrandMonthlySummary {
  brandId: string;
  brandCode: string | null;
  brandName: string;
  description: string | null;
  isActive: boolean;
  staffingMode: "DEDICATED" | "SHARED" | "UNCONFIGURED";
  processCount: number;
  processes: ScopeMonthlySummary[];
  assignedEmployees: Array<{
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    podId: string | null;
    podName: string | null;
    processes: Array<{
      brandProcessId: string;
      processName: string;
      role: AssignmentRole;
      allocationPercentage: number;
    }>;
    totalBrandAllocationPercentage: number;
  }>;
  timezones: string[];
  missingRuleScopeCount: number;
  operatingDays: number;
  requiredSlots: number;
  coveredSlots: number;
  uncoveredSlots: number;
  scheduledShifts: number;
  coveragePercentage: number | null;
  criticalConflicts: number;
  warningConflicts: number;
  unresolvedConflicts: OperationalConflictItem[];
}

export interface ProcessMonthlySummary {
  processId: string;
  processCode: string | null;
  processName: string;
  description: string | null;
  isActive: boolean;
  brandCount: number;
  brandScopes: ScopeMonthlySummary[];
  assignedEmployees: Array<{
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    podId: string | null;
    podName: string | null;
    brands: Array<{
      brandProcessId: string;
      brandName: string;
      role: AssignmentRole;
      allocationPercentage: number;
    }>;
    totalProcessAllocationPercentage: number;
  }>;
  missingRuleScopeCount: number;
  operatingDays: number;
  uncoveredOperatingDays: Array<{
    date: string;
    brandProcessId: string;
    brandName: string;
    requiredStaff: number;
    scheduledStaff: number;
    rosterId: string | null;
  }>;
  dailyCoverage: Array<{
    date: string;
    dayLabel: string;
    operatingBrands: number;
    missingRuleBrands: number;
    requiredStaff: number;
    scheduledStaff: number;
    coveredStaff: number;
  }>;
  requiredSlots: number;
  coveredSlots: number;
  uncoveredSlots: number;
  scheduledShifts: number;
  coveragePercentage: number | null;
  criticalConflicts: number;
  warningConflicts: number;
  relevantConflicts: OperationalConflictItem[];
}

export interface EmployeeShiftDetail {
  id: string;
  rosterId: string | null;
  brandProcessId: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  shiftDate: string;
  shiftStart: string;
  shiftEnd: string;
  hours: number;
  timezone: string;
  entryStatus: RosterEntryStatus;
  isOverride: boolean;
}

export interface EmployeeWeeklyWorkload {
  weekStart: string;
  weekEnd: string;
  scheduledHours: number;
  capacityHours: number;
  utilizationPercentage: number | null;
  shiftsCount: number;
  byScope: Array<{
    brandProcessId: string;
    brandName: string;
    processName: string;
    allocationPercentage: number;
    allocatedHours: number;
    scheduledHours: number;
  }>;
}

export interface EmployeeCalendarDay {
  date: string;
  dayLabel: string;
  shifts: EmployeeShiftDetail[];
  markers: Array<{
    type: "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF";
    label: string;
    brandProcessId?: string;
    brandName?: string;
  }>;
  conflicts: OperationalConflictItem[];
}

export interface EmployeeMonthlySummary {
  employeeId: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  employmentType: EmploymentType;
  isActive: boolean;
  timezone: string;
  podId: string | null;
  podName: string | null;
  weeklyCapacityHours: number;
  monthlyTargetCapacityHours: number;
  totalActiveAllocationPercentage: number;
  isMultiBrand: boolean;
  isMultiProcess: boolean;
  assignments: Array<{
    assignmentId: string;
    brandProcessId: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    staffingMode: string;
    role: AssignmentRole;
    status: AssignmentStatus;
    allocationPercentage: number;
  }>;
  totalScheduledShifts: number;
  totalScheduledHours: number;
  allocationUtilizationPercentage: number | null;
  capacityUtilizationPercentage: number | null;
  weeklyOffDaysCount: number;
  approvedLeaveDaysCount: number;
  compOffDaysCount: number;
  holidayDaysCount: number;
  weeklyWorkload: EmployeeWeeklyWorkload[];
  calendarDays: EmployeeCalendarDay[];
  conflicts: OperationalConflictItem[];
  conflictBreakdown: {
    overlappingShifts: number;
    insufficientRest: number;
    unavailabilityConflicts: number;
    allocationOrCapacityConflicts: number;
    otherConflicts: number;
  };
}

export interface MonthlyCalendarDay {
  date: string;
  dayOfMonth: number;
  dayLabel: string;
  operatingScopesCount: number;
  coveredScopesCount: number;
  uncoveredScopesCount: number;
  missingRuleScopesCount: number;
  holidayScopesCount: number;
  closedScopesCount: number;
  requiredStaff: number;
  scheduledStaff: number;
  criticalConflicts: number;
  warningConflicts: number;
  scopeStatuses: Array<{
    brandProcessId: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    rosterId: string | null;
    dayStatus: RosterDaySummary["dayStatus"];
    requiredStaff: number;
    scheduledStaff: number;
    covered: boolean;
    holidayName: string | null;
    startTime: string | null;
    endTime: string | null;
  }>;
  entries: Array<{
    id: string;
    rosterId: string | null;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    podId: string | null;
    podName: string | null;
    brandProcessId: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    entryStatus: RosterEntryStatus;
    shiftStart: string;
    shiftEnd: string;
    timezone: string;
    hours: number;
  }>;
  holidays: Array<{
    id: string;
    name: string;
    scope: HolidayScope;
    isMandatoryOff: boolean;
  }>;
}

export interface MonthlyOperationalSnapshot {
  year: number;
  month: number;
  periodLabel: string;
  totals: {
    totalScopes: number;
    totalEmployees: number;
    activeAssignedEmployees: number;
    activeBrands: number;
    activeProcesses: number;
    activePods: number;
    totalScheduledShifts: number;
    requiredSlots: number;
    coveredSlots: number;
    uncoveredSlots: number;
    coveragePercentage: number | null;
    coverageLabel: string;
    operatingDays: number;
    coveredDays: number;
    missingRuleScopes: number;
    criticalConflicts: number;
    warningConflicts: number;
    infoConflicts: number;
    totalConflicts: number;
    groupedConflictsCount: number;
    rosterStatusCounts: {
      DRAFT: number;
      UNDER_REVIEW: number;
      PUBLISHED: number;
      ARCHIVED: number;
      NOT_GENERATED: number;
    };
  };
  scopes: ScopeMonthlySummary[];
  pods: PodMonthlySummary[];
  brands: BrandMonthlySummary[];
  processes: ProcessMonthlySummary[];
  employees: EmployeeMonthlySummary[];
  calendarDays: MonthlyCalendarDay[];
  conflicts: OperationalConflictItem[];
  groupedConflicts: GroupedConflictItem[];
}

function dayDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(date: Date, amount: number): Date {
  return new Date(date.getTime() + amount * DAY_MS);
}

function startOfWeek(date: Date): Date {
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  return addDays(date, -mondayOffset);
}

function formatTimeHHMM(value: Date): string {
  return `${String(value.getUTCHours()).padStart(2, "0")}:${String(value.getUTCMinutes()).padStart(2, "0")}`;
}

export function classifyConflictCategory(type: RosterConflictType): ConflictCategory {
  switch (type) {
    case "MISSING_WORKING_RULE":
    case "AMBIGUOUS_WORKING_RULE":
    case "INVALID_WORKING_DAY":
    case "INVALID_SHIFT_TIMING":
    case "INVALID_TIMEZONE":
    case "INACTIVE_BRAND_PROCESS":
      return "Configuration";
    case "INSUFFICIENT_ASSIGNED_HEADCOUNT":
    case "EXCESS_ASSIGNED_HEADCOUNT":
    case "STAFFING_SHORTAGE":
    case "MAX_STAFFING_EXCEEDED":
      return "Staffing & Coverage";
    case "EMPLOYEE_ALLOCATION_LIMIT":
    case "EMPLOYEE_CAPACITY_LIMIT":
    case "MAX_CONSECUTIVE_DAYS":
      return "Capacity & Allocation";
    case "EMPLOYEE_OVERLAPPING_SHIFT":
    case "PUBLISHED_ROSTER_CONFLICT":
    case "MINIMUM_REST_VIOLATION":
      return "Shift Timing & Rest";
    case "APPROVED_LEAVE_CONFLICT":
    case "WEEKLY_OFF_CONFLICT":
    case "HOLIDAY_CONFLICT":
    case "COMPOFF_USAGE_INVALID":
      return "Availability & Leave";
    case "EMPLOYEE_INACTIVE":
    case "INVALID_ASSIGNMENT":
    case "DUPLICATE_EMPLOYEE_ASSIGNMENT":
      return "Assignment & Eligibility";
  }
}

function normalizeRootMessage(type: RosterConflictType, message: string): string {
  if (type === "MISSING_WORKING_RULE") {
    return "No active Working Rule covers dates in this period for this Brand–Process.";
  }
  if (type === "AMBIGUOUS_WORKING_RULE") {
    return "Multiple active Working Rules overlap on dates in this period.";
  }
  if (type === "STAFFING_SHORTAGE") {
    return message
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "affected date(s)")
      .replace(/generated \d+/g, "generated fewer shifts")
      .replace(/only \d+ scheduled shift\(s\)/g, "fewer scheduled shift(s)");
  }
  return message.replace(/\b\d{4}-\d{2}-\d{2}\b/g, "affected date(s)");
}

function formatDateRangeLabel(dates: string[]): string {
  if (dates.length === 0) return "Whole period";
  const sorted = [...new Set(dates)].sort();
  if (sorted.length === 1) return sorted[0]!;
  return `${sorted[0]} → ${sorted[sorted.length - 1]} (${sorted.length} days)`;
}

export function groupOperationalConflicts(
  conflicts: OperationalConflictItem[],
): GroupedConflictItem[] {
  const buckets = new Map<
    string,
    {
      sample: OperationalConflictItem;
      dates: Set<string>;
      podIds: Set<string>;
      podNames: Set<string>;
    }
  >();

  for (const conflict of conflicts) {
    const normalized = normalizeRootMessage(conflict.type, conflict.message);
    const key = conflict.type === "STAFFING_SHORTAGE" && !conflict.employeeId
      ? [conflict.brandProcessId, conflict.type, conflict.severity, "scope"].join("|")
      : [
          conflict.brandProcessId,
          conflict.type,
          conflict.severity,
          conflict.employeeId ?? "scope",
          normalized,
        ].join("|");

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        sample: conflict,
        dates: new Set<string>(),
        podIds: new Set<string>(),
        podNames: new Set<string>(),
      };
      buckets.set(key, bucket);
    }
    if (conflict.date) bucket.dates.add(conflict.date);
    for (const pid of conflict.podIds) bucket.podIds.add(pid);
    for (const pname of conflict.podNames) bucket.podNames.add(pname);
  }

  const severityRank = { CRITICAL: 0, WARNING: 1, INFO: 2 };
  return [...buckets.entries()]
    .map(([groupKey, bucket]) => {
      const dates = [...bucket.dates].sort();
      const occurrences = Math.max(1, dates.length);
      const { sample } = bucket;
      let summaryMessage = sample.message;
      if (occurrences > 1) {
        if (sample.type === "MISSING_WORKING_RULE") {
          summaryMessage = `No active Working Rule covers ${dates[0]} through ${dates[dates.length - 1]} (${occurrences} days) for ${sample.brandName} — ${sample.processName}.`;
        } else if (sample.type === "STAFFING_SHORTAGE") {
          summaryMessage = `Staffing shortage across ${occurrences} operating day(s) (${dates[0]} → ${dates[dates.length - 1]}): ${sample.message}`;
        } else {
          summaryMessage = `${normalizeRootMessage(sample.type, sample.message)} (${occurrences} occurrences).`;
        }
      }

      return {
        groupKey,
        type: sample.type,
        category: sample.category,
        severity: sample.severity,
        brandProcessId: sample.brandProcessId,
        brandId: sample.brandId,
        brandName: sample.brandName,
        processId: sample.processId,
        processName: sample.processName,
        rosterId: sample.rosterId,
        rosterStatus: sample.rosterStatus,
        employeeId: sample.employeeId,
        employeeName: sample.employeeName,
        employeeCode: sample.employeeCode,
        podIds: [...bucket.podIds],
        podNames: [...bucket.podNames],
        occurrences,
        dates,
        dateRangeLabel: formatDateRangeLabel(dates),
        summaryMessage,
        correctiveAction: sample.correctiveAction,
      };
    })
    .sort(
      (a, b) =>
        severityRank[a.severity] - severityRank[b.severity] ||
        b.occurrences - a.occurrences ||
        a.brandName.localeCompare(b.brandName) ||
        a.processName.localeCompare(b.processName) ||
        a.type.localeCompare(b.type),
    );
}

function entryHoursForScope(
  ruleList: RosterWorkingRule[],
  entry: { shiftDate: Date; shiftStart: Date; shiftEnd: Date; entryStatus: RosterEntryStatus },
): number {
  if (entry.entryStatus !== RosterEntryStatus.SCHEDULED) return 0;
  const applicable = ruleList.filter(
    (rule) =>
      rule.isActive &&
      rule.effectiveFrom <= entry.shiftDate &&
      (!rule.effectiveTo || rule.effectiveTo >= entry.shiftDate),
  );
  if (applicable.length === 1) {
    return dailyWorkingHoursForDate(applicable[0]!, entry.shiftDate);
  }
  return Math.max(0, (entry.shiftEnd.getTime() - entry.shiftStart.getTime()) / HOUR_MS);
}

function summarizeWorkingRules(rules: RosterWorkingRule[]): WorkingRuleSummaryItem[] {
  return rules.map((rule) => ({
    id: rule.id,
    effectiveFrom: rosterDateString(rule.effectiveFrom),
    effectiveTo: rule.effectiveTo ? rosterDateString(rule.effectiveTo) : null,
    workStartTime: formatTimeHHMM(rule.workStartTime),
    workEndTime: formatTimeHHMM(rule.workEndTime),
    crossesMidnight: rule.crossesMidnight,
    dailyWorkingHours: rule.dailyWorkingHours,
    minStaffing: rule.minStaffing,
    maxStaffing: rule.maxStaffing,
    operatesOnSundays: rule.operatesOnSundays,
    operatesOnPublicHolidays: rule.operatesOnPublicHolidays,
    maxConsecutiveWorkDays: rule.maxConsecutiveWorkDays,
    minRestHoursBetweenShift: rule.minRestHoursBetweenShift,
    operatingDays: rule.operatingDays.map((d) => ({
      dayOfWeek: d.dayOfWeek,
      isOperating: d.isOperating,
      minStaffingOverride: d.minStaffingOverride,
    })),
  }));
}

export function buildMonthlyOperationalSnapshot(params: {
  year: number;
  month: number;
  scopes: AnalyticsScopeSource[];
  pods: AnalyticsPodSource[];
  employees: AnalyticsEmployeeSource[];
  allHolidays: RosterHoliday[];
  allLeaves: RosterLeave[];
  allWeeklyOffPatterns: RosterWeeklyOffPattern[];
  allAssignments?: Array<{
    id: string;
    employeeId: string;
    brandProcessId: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    staffingMode: string;
    role: AssignmentRole;
    status: AssignmentStatus;
    allocationPercentage: number;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  }>;
}): MonthlyOperationalSnapshot {
  const { year, month, scopes, pods, employees, allHolidays, allLeaves, allWeeklyOffPatterns } = params;
  const monthStart = dayDate(year, month, 1);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthEnd = dayDate(year, month, daysInMonth);
  const periodLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(monthStart);

  const employeeById = new Map(employees.map((e) => [e.id, e]));

  // Build flat list of existing entries across all active rosters in this month
  // so cross-scope validation (overlapping shifts, rest, weekly hours) sees everything.
  const allActiveScopeEntries: Array<{
    scopeId: string;
    rosterId: string;
    rosterStatus: RosterStatus;
    entry: RosterExistingEntry;
  }> = [];

  for (const s of scopes) {
    if (!s.roster || s.roster.status === RosterStatus.ARCHIVED) continue;
    for (const entry of s.roster.entries) {
      const hours = entryHoursForScope(s.engineInput.rules, entry);
      const applicableRules = s.engineInput.rules.filter(
        (rule) =>
          rule.isActive &&
          rule.effectiveFrom <= entry.shiftDate &&
          (!rule.effectiveTo || rule.effectiveTo >= entry.shiftDate),
      );
      const activeRule = applicableRules.length === 1 ? applicableRules[0]! : null;
      const assignment = s.engineInput.assignments.find((a) => a.id === entry.assignmentId);
      allActiveScopeEntries.push({
        scopeId: s.engineInput.scope.id,
        rosterId: s.roster.id,
        rosterStatus: s.roster.status,
        entry: {
          id: entry.id,
          rosterId: s.roster.id,
          employeeId: entry.employeeId,
          brandProcessId: entry.brandProcessId || s.engineInput.scope.id,
          shiftDate: entry.shiftDate,
          shiftStart: entry.shiftStart,
          shiftEnd: entry.shiftEnd,
          entryStatus: entry.entryStatus,
          rosterStatus: s.roster.status,
          allocationPercentage: assignment?.allocationPercentage ?? null,
          workingHours: hours,
          minRestHoursBetweenShift: activeRule?.minRestHoursBetweenShift ?? null,
        },
      });
    }
  }

  // Analyze each scope using the exact Phase 5 engine
  const scopeAnalyses = new Map<string, RosterAnalysis>();
  const scopeSummaries: ScopeMonthlySummary[] = [];
  const allConflicts: OperationalConflictItem[] = [];

  const rosterStatusCounts = {
    DRAFT: 0,
    UNDER_REVIEW: 0,
    PUBLISHED: 0,
    ARCHIVED: 0,
    NOT_GENERATED: 0,
  };

  for (const s of scopes) {
    const scopeId = s.engineInput.scope.id;
    const assignedEmpIds = new Set(
      s.engineInput.assignments
        .filter((a) => a.status === AssignmentStatus.ACTIVE)
        .map((a) => a.employeeId),
    );
    const externalEntries = allActiveScopeEntries
      .filter((item) => item.scopeId !== scopeId && assignedEmpIds.has(item.entry.employeeId))
      .map((item) => item.entry);

    const inputWithExternal: RosterEngineInput = {
      ...s.engineInput,
      existingEntries: externalEntries.length > 0 ? externalEntries : s.engineInput.existingEntries,
    };

    const currentDrafts: RosterEntryDraft[] = s.roster ? s.roster.entries : [];
    const analysis = analyzeRosterEntries(inputWithExternal, currentDrafts);
    scopeAnalyses.set(scopeId, analysis);

    const rosterStatus: RosterStatus | "NOT_GENERATED" = s.roster ? s.roster.status : "NOT_GENERATED";
    rosterStatusCounts[rosterStatus] += 1;

    const assignedEmployees: AssignedEmployeeSummary[] = s.engineInput.assignments
      .filter(
        (a) =>
          a.status === AssignmentStatus.ACTIVE &&
          a.effectiveFrom <= monthEnd &&
          (!a.effectiveTo || a.effectiveTo >= monthStart),
      )
      .map((a) => ({
        assignmentId: a.id,
        employeeId: a.employeeId,
        employeeCode: a.employee.employeeCode,
        employeeName: a.employee.name,
        podId: a.employee.podId,
        podName: a.employee.podName,
        role: a.role,
        status: a.status,
        allocationPercentage: a.allocationPercentage,
        weeklyCapacityHours: a.employee.weeklyCapacityHours,
        isActive: a.employee.isActive,
      }));

    const scopePodIds = [...new Set(assignedEmployees.map((a) => a.podId).filter((id): id is string => Boolean(id)))];
    const scopePodNames = [...new Set(assignedEmployees.map((a) => a.podName).filter((name): name is string => Boolean(name)))];

    const missingRuleDays = analysis.days.filter((d) => d.dayStatus === "CONFIGURATION_MISSING").length;
    const holidayDays = analysis.days.filter((d) => d.dayStatus === "HOLIDAY").length;
    const closedDays = analysis.days.filter((d) => d.dayStatus === "CLOSED").length;
    const uncoveredDays = analysis.days.filter((d) => d.operating && !d.covered).length;
    const uncoveredSlots = Math.max(0, analysis.requiredSlots - analysis.coveredSlots);

    const criticalConflicts = analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;
    const warningConflicts = analysis.conflicts.filter((c) => c.severity === "WARNING").length;
    const infoConflicts = analysis.conflicts.filter((c) => c.severity === "INFO").length;

    scopeSummaries.push({
      brandProcessId: scopeId,
      brandId: s.engineInput.scope.brandId,
      brandName: s.engineInput.scope.brandName,
      processId: s.engineInput.scope.processId,
      processName: s.engineInput.scope.processName,
      staffingMode: s.engineInput.scope.staffingMode,
      timezone: s.engineInput.scope.timezone,
      minHeadcount: s.engineInput.scope.minHeadcount,
      maxHeadcount: s.engineInput.scope.maxHeadcount,
      rosterId: s.roster?.id ?? null,
      rosterVersion: s.roster?.version ?? null,
      rosterStatus,
      hasWorkingRule: s.engineInput.rules.length > 0,
      workingRules: summarizeWorkingRules(s.engineInput.rules),
      totalEmployees: analysis.totalEmployees,
      assignedEmployees,
      podIds: scopePodIds,
      podNames: scopePodNames,
      operatingDays: analysis.workingDays,
      coveredDays: analysis.coveredDays,
      uncoveredDays,
      missingRuleDays,
      holidayDays,
      closedDays,
      requiredSlots: analysis.requiredSlots,
      coveredSlots: analysis.coveredSlots,
      uncoveredSlots,
      scheduledShifts: analysis.totalScheduledShifts,
      coveragePercentage: analysis.coveragePercentage,
      criticalConflicts,
      warningConflicts,
      infoConflicts,
      totalConflicts: analysis.conflicts.length,
      days: analysis.days,
    });

    for (const conflict of analysis.conflicts) {
      const emp = conflict.employeeId ? employeeById.get(conflict.employeeId) : undefined;
      const podIds = emp
        ? emp.podId
          ? [emp.podId]
          : []
        : scopePodIds;
      const podNames = emp
        ? emp.podName
          ? [emp.podName]
          : []
        : scopePodNames;

      allConflicts.push({
        ...conflict,
        key: `${scopeId}:${conflict.key}`,
        brandId: s.engineInput.scope.brandId,
        processId: s.engineInput.scope.processId,
        rosterId: s.roster?.id ?? null,
        rosterStatus,
        category: classifyConflictCategory(conflict.type),
        podIds,
        podNames,
      });
    }
  }

  const scopeSummaryMap = new Map(scopeSummaries.map((s) => [s.brandProcessId, s]));
  const scopeSourceMap = new Map(scopes.map((s) => [s.engineInput.scope.id, s]));

  // Compute weekday count in month for prorated monthly capacity
  let weekdaysInMonth = 0;
  const weekBucketsMeta = new Map<string, { weekStart: string; weekEnd: string }>();
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = dayDate(year, month, d);
    const dow = dt.getUTCDay();
    if (dow !== 0 && dow !== 6) weekdaysInMonth += 1;
    const wkStart = startOfWeek(dt);
    const wkKey = rosterDateString(wkStart);
    if (!weekBucketsMeta.has(wkKey)) {
      weekBucketsMeta.set(wkKey, {
        weekStart: wkKey,
        weekEnd: rosterDateString(addDays(wkStart, 6)),
      });
    }
  }
  const orderedWeekKeys = [...weekBucketsMeta.keys()].sort();

  // Build assignments lookup per employee
  const assignmentsByEmployee = new Map<
    string,
    Array<{
      assignmentId: string;
      brandProcessId: string;
      brandId: string;
      brandName: string;
      processId: string;
      processName: string;
      staffingMode: string;
      role: AssignmentRole;
      status: AssignmentStatus;
      allocationPercentage: number;
    }>
  >();

  if (params.allAssignments) {
    for (const a of params.allAssignments) {
      if (a.effectiveFrom > monthEnd || (a.effectiveTo && a.effectiveTo < monthStart)) continue;
      const list = assignmentsByEmployee.get(a.employeeId) ?? [];
      list.push({
        assignmentId: a.id,
        brandProcessId: a.brandProcessId,
        brandId: a.brandId,
        brandName: a.brandName,
        processId: a.processId,
        processName: a.processName,
        staffingMode: a.staffingMode,
        role: a.role,
        status: a.status,
        allocationPercentage: a.allocationPercentage,
      });
      assignmentsByEmployee.set(a.employeeId, list);
    }
  } else {
    for (const s of scopes) {
      for (const a of s.engineInput.assignments) {
        if (a.effectiveFrom > monthEnd || (a.effectiveTo && a.effectiveTo < monthStart)) continue;
        const list = assignmentsByEmployee.get(a.employeeId) ?? [];
        list.push({
          assignmentId: a.id,
          brandProcessId: s.engineInput.scope.id,
          brandId: s.engineInput.scope.brandId,
          brandName: s.engineInput.scope.brandName,
          processId: s.engineInput.scope.processId,
          processName: s.engineInput.scope.processName,
          staffingMode: s.engineInput.scope.staffingMode,
          role: a.role,
          status: a.status,
          allocationPercentage: a.allocationPercentage,
        });
        assignmentsByEmployee.set(a.employeeId, list);
      }
    }
  }

  // Collect all roster entries per employee across all scopes in the month
  const entriesByEmployee = new Map<
    string,
    Array<{
      id: string;
      rosterId: string | null;
      brandProcessId: string;
      brandId: string;
      brandName: string;
      processId: string;
      processName: string;
      shiftDate: string;
      shiftDateObj: Date;
      shiftStart: string;
      shiftEnd: string;
      hours: number;
      timezone: string;
      entryStatus: RosterEntryStatus;
      isOverride: boolean;
    }>
  >();

  for (const s of scopes) {
    if (!s.roster || s.roster.status === RosterStatus.ARCHIVED) continue;
    for (const e of s.roster.entries) {
      if (e.entryStatus === RosterEntryStatus.CANCELLED) continue;
      const hours = entryHoursForScope(s.engineInput.rules, e);
      const list = entriesByEmployee.get(e.employeeId) ?? [];
      list.push({
        id: e.id,
        rosterId: s.roster.id,
        brandProcessId: s.engineInput.scope.id,
        brandId: s.engineInput.scope.brandId,
        brandName: s.engineInput.scope.brandName,
        processId: s.engineInput.scope.processId,
        processName: s.engineInput.scope.processName,
        shiftDate: rosterDateString(e.shiftDate),
        shiftDateObj: e.shiftDate,
        shiftStart: e.shiftStart.toISOString(),
        shiftEnd: e.shiftEnd.toISOString(),
        hours,
        timezone: s.engineInput.scope.timezone,
        entryStatus: e.entryStatus,
        isOverride: e.isOverride,
      });
      entriesByEmployee.set(e.employeeId, list);
    }
  }

  // Build EmployeeMonthlySummary for all employees
  const employeeSummaries: EmployeeMonthlySummary[] = employees.map((emp) => {
    const empAssignments = assignmentsByEmployee.get(emp.id) ?? [];
    const activeAssignments = empAssignments.filter((a) => a.status === AssignmentStatus.ACTIVE);
    const totalActiveAllocationPercentage = activeAssignments.reduce(
      (sum, a) => sum + a.allocationPercentage,
      0,
    );
    const distinctBrands = new Set(activeAssignments.map((a) => a.brandId));
    const distinctScopes = new Set(activeAssignments.map((a) => a.brandProcessId));

    const empEntries = entriesByEmployee.get(emp.id) ?? [];
    const scheduledShifts = empEntries.filter((e) => e.entryStatus === RosterEntryStatus.SCHEDULED);
    const totalScheduledHours = Number(
      scheduledShifts.reduce((sum, e) => sum + e.hours, 0).toFixed(2),
    );

    const monthlyTargetCapacityHours = Number(
      ((emp.weeklyCapacityHours / 5) * weekdaysInMonth).toFixed(2),
    );
    const allocatedTargetHours =
      totalActiveAllocationPercentage > 0
        ? (monthlyTargetCapacityHours * Math.min(100, totalActiveAllocationPercentage)) / 100
        : 0;

    const allocationUtilizationPercentage =
      allocatedTargetHours > 0
        ? Math.round((totalScheduledHours * 100) / allocatedTargetHours)
        : null;
    const capacityUtilizationPercentage =
      monthlyTargetCapacityHours > 0
        ? Math.round((totalScheduledHours * 100) / monthlyTargetCapacityHours)
        : null;

    // Weekly workload
    const weeklyWorkload: EmployeeWeeklyWorkload[] = orderedWeekKeys.map((wkKey) => {
      const meta = weekBucketsMeta.get(wkKey)!;
      const weekShifts = scheduledShifts.filter(
        (s) => rosterDateString(startOfWeek(s.shiftDateObj)) === wkKey,
      );
      const scheduledHours = Number(
        weekShifts.reduce((sum, s) => sum + s.hours, 0).toFixed(2),
      );
      const byScope = activeAssignments.map((asgn) => {
        const scopeHours = weekShifts
          .filter((s) => s.brandProcessId === asgn.brandProcessId)
          .reduce((sum, s) => sum + s.hours, 0);
        return {
          brandProcessId: asgn.brandProcessId,
          brandName: asgn.brandName,
          processName: asgn.processName,
          allocationPercentage: asgn.allocationPercentage,
          allocatedHours: Number(
            ((emp.weeklyCapacityHours * asgn.allocationPercentage) / 100).toFixed(2),
          ),
          scheduledHours: Number(scopeHours.toFixed(2)),
        };
      });
      return {
        weekStart: meta.weekStart,
        weekEnd: meta.weekEnd,
        scheduledHours,
        capacityHours: emp.weeklyCapacityHours,
        utilizationPercentage:
          emp.weeklyCapacityHours > 0
            ? Math.round((scheduledHours * 100) / emp.weeklyCapacityHours)
            : null,
        shiftsCount: weekShifts.length,
        byScope,
      };
    });

    // Employee conflicts
    const empConflicts = allConflicts.filter((c) => c.employeeId === emp.id);
    const empLeaves = allLeaves.filter(
      (l) =>
        l.employeeId === emp.id &&
        l.status === RequestStatus.APPROVED &&
        l.startDate <= monthEnd &&
        l.endDate >= monthStart,
    );
    const empPatterns = allWeeklyOffPatterns.filter(
      (w) =>
        w.employeeId === emp.id &&
        w.isActive &&
        w.effectiveFrom <= monthEnd &&
        (!w.effectiveTo || w.effectiveTo >= monthStart),
    );

    let weeklyOffDaysCount = 0;
    let approvedLeaveDaysCount = 0;
    let compOffDaysCount = 0;
    let holidayDaysCount = 0;

    const calendarDays: EmployeeCalendarDay[] = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = dayDate(year, month, d);
      const dateStr = rosterDateString(dt);
      const dayLabel = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        timeZone: "UTC",
      }).format(dt);

      const dayShifts: EmployeeShiftDetail[] = scheduledShifts
        .filter((s) => s.shiftDate === dateStr)
        .map((s) => ({
          id: s.id,
          rosterId: s.rosterId,
          brandProcessId: s.brandProcessId,
          brandId: s.brandId,
          brandName: s.brandName,
          processId: s.processId,
          processName: s.processName,
          shiftDate: s.shiftDate,
          shiftStart: s.shiftStart,
          shiftEnd: s.shiftEnd,
          hours: s.hours,
          timezone: s.timezone,
          entryStatus: s.entryStatus,
          isOverride: s.isOverride,
        }));

      const markers: EmployeeCalendarDay["markers"] = [];
      const seenMarkerKeys = new Set<string>();

      // Roster availability markers
      for (const entry of empEntries.filter(
        (item) => item.shiftDate === dateStr && item.entryStatus !== RosterEntryStatus.SCHEDULED,
      )) {
        const markerType =
          entry.entryStatus === RosterEntryStatus.WEEKLY_OFF
            ? "WEEKLY_OFF"
            : entry.entryStatus === RosterEntryStatus.HOLIDAY
              ? "HOLIDAY"
              : entry.entryStatus === RosterEntryStatus.COMP_OFF
                ? "COMP_OFF"
                : "LEAVE";
        const mKey = `${markerType}:${entry.brandProcessId}`;
        if (!seenMarkerKeys.has(mKey)) {
          seenMarkerKeys.add(mKey);
          markers.push({
            type: markerType,
            label: `${markerType.replaceAll("_", " ")} (${entry.brandName})`,
            brandProcessId: entry.brandProcessId,
            brandName: entry.brandName,
          });
        }
      }

      // Live weekly off patterns (covers scopes without rules/entries too)
      const hasWeeklyOffPattern = empPatterns.some((pattern) =>
        weeklyOffAppliesOnDate(pattern, dt),
      );
      if (hasWeeklyOffPattern && !markers.some((m) => m.type === "WEEKLY_OFF")) {
        markers.push({ type: "WEEKLY_OFF", label: "Weekly off pattern" });
      }

      // Live approved leaves & comp-offs
      for (const leave of empLeaves) {
        if (dt >= leave.startDate && dt <= leave.endDate) {
          const isComp = leave.leaveType === LeaveType.COMP_OFF;
          const markerType = isComp ? "COMP_OFF" : "LEAVE";
          if (!markers.some((m) => m.type === markerType)) {
            markers.push({
              type: markerType,
              label: isComp
                ? "Approved Comp-Off"
                : `Approved ${leave.leaveType.toLowerCase()} leave${leave.isHalfDay ? " (Half day)" : ""}`,
            });
          }
        }
      }

      // Live holidays matching employee's assigned brands/scopes or company-wide
      for (const holiday of allHolidays) {
        if (rosterDateString(holiday.date) !== dateStr) continue;
        const applies =
          holiday.scope === HolidayScope.COMPANY_WIDE ||
          (holiday.scope === HolidayScope.BRAND &&
            activeAssignments.some((a) => a.brandId === holiday.brandId)) ||
          (holiday.scope === HolidayScope.BRAND_PROCESS &&
            activeAssignments.some((a) => a.brandProcessId === holiday.brandProcessId));
        if (applies && !markers.some((m) => m.type === "HOLIDAY" && m.label.includes(holiday.name))) {
          markers.push({
            type: "HOLIDAY",
            label: `Holiday: ${holiday.name}`,
          });
        }
      }

      if (markers.some((m) => m.type === "WEEKLY_OFF")) weeklyOffDaysCount += 1;
      if (markers.some((m) => m.type === "LEAVE")) approvedLeaveDaysCount += 1;
      if (markers.some((m) => m.type === "COMP_OFF")) compOffDaysCount += 1;
      if (markers.some((m) => m.type === "HOLIDAY")) holidayDaysCount += 1;

      calendarDays.push({
        date: dateStr,
        dayLabel,
        shifts: dayShifts,
        markers,
        conflicts: empConflicts.filter((c) => c.date === dateStr),
      });
    }

    const conflictBreakdown = {
      overlappingShifts: empConflicts.filter(
        (c) => c.type === "EMPLOYEE_OVERLAPPING_SHIFT" || c.type === "PUBLISHED_ROSTER_CONFLICT",
      ).length,
      insufficientRest: empConflicts.filter((c) => c.type === "MINIMUM_REST_VIOLATION").length,
      unavailabilityConflicts: empConflicts.filter(
        (c) =>
          c.type === "APPROVED_LEAVE_CONFLICT" ||
          c.type === "WEEKLY_OFF_CONFLICT" ||
          c.type === "HOLIDAY_CONFLICT" ||
          c.type === "COMPOFF_USAGE_INVALID",
      ).length,
      allocationOrCapacityConflicts: empConflicts.filter(
        (c) =>
          c.type === "EMPLOYEE_ALLOCATION_LIMIT" ||
          c.type === "EMPLOYEE_CAPACITY_LIMIT" ||
          c.type === "MAX_CONSECUTIVE_DAYS",
      ).length,
      otherConflicts: 0,
    };
    conflictBreakdown.otherConflicts =
      empConflicts.length -
      conflictBreakdown.overlappingShifts -
      conflictBreakdown.insufficientRest -
      conflictBreakdown.unavailabilityConflicts -
      conflictBreakdown.allocationOrCapacityConflicts;

    return {
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      email: emp.email,
      designation: emp.designation,
      employmentType: emp.employmentType,
      isActive: emp.isActive,
      timezone: emp.timezone,
      podId: emp.podId,
      podName: emp.podName,
      weeklyCapacityHours: emp.weeklyCapacityHours,
      monthlyTargetCapacityHours,
      totalActiveAllocationPercentage,
      isMultiBrand: distinctBrands.size > 1,
      isMultiProcess: distinctScopes.size > 1,
      assignments: empAssignments,
      totalScheduledShifts: scheduledShifts.length,
      totalScheduledHours,
      allocationUtilizationPercentage,
      capacityUtilizationPercentage,
      weeklyOffDaysCount,
      approvedLeaveDaysCount,
      compOffDaysCount,
      holidayDaysCount,
      weeklyWorkload,
      calendarDays,
      conflicts: empConflicts,
      conflictBreakdown,
    };
  });

  const empSummaryById = new Map(employeeSummaries.map((e) => [e.employeeId, e]));

  // Pod summaries (including unassigned bucket if needed)
  const podSummaries: PodMonthlySummary[] = pods.map((pod) => {
    const members = employeeSummaries.filter((e) => e.podId === pod.id);
    const memberIds = new Set(members.map((m) => m.employeeId));
    const affectedScopeIds = new Set<string>();
    for (const m of members) {
      for (const a of m.assignments) {
        if (a.status === AssignmentStatus.ACTIVE) affectedScopeIds.add(a.brandProcessId);
      }
    }
    const affectedScopes = [...affectedScopeIds]
      .map((id) => scopeSummaryMap.get(id))
      .filter((s): s is ScopeMonthlySummary => Boolean(s))
      .map((s) => ({
        brandProcessId: s.brandProcessId,
        brandName: s.brandName,
        processName: s.processName,
        requiredSlots: s.requiredSlots,
        coveredSlots: s.coveredSlots,
        uncoveredSlots: s.uncoveredSlots,
        coveragePercentage: s.coveragePercentage,
        rosterId: s.rosterId,
      }));

    const podConflicts = allConflicts.filter(
      (c) =>
        (c.employeeId && memberIds.has(c.employeeId)) ||
        c.podIds.includes(pod.id),
    );

    const memberRows: PodMemberRosterSummary[] = members.map((m) => {
      const empSource = employeeById.get(m.employeeId)!;
      const critCount = m.conflicts.filter((c) => c.severity === "CRITICAL").length;
      return {
        employeeId: m.employeeId,
        employeeCode: m.employeeCode,
        employeeName: m.name,
        designation: m.designation,
        employmentType: m.employmentType,
        isActive: m.isActive,
        isLead: pod.lead?.id === m.employeeId,
        weeklyCapacityHours: empSource.weeklyCapacityHours,
        totalActiveAllocationPercentage: m.totalActiveAllocationPercentage,
        assignments: m.assignments
          .filter((a) => a.status === AssignmentStatus.ACTIVE)
          .map((a) => ({
            brandProcessId: a.brandProcessId,
            brandId: a.brandId,
            brandName: a.brandName,
            processId: a.processId,
            processName: a.processName,
            role: a.role,
            allocationPercentage: a.allocationPercentage,
          })),
        scheduledShifts: m.totalScheduledShifts,
        scheduledHours: m.totalScheduledHours,
        weeklyOffDays: m.weeklyOffDaysCount,
        approvedLeaveDays: m.approvedLeaveDaysCount,
        compOffDays: m.compOffDaysCount,
        capacityUtilizationPercentage: m.capacityUtilizationPercentage,
        conflictCount: m.conflicts.length,
        criticalConflictCount: critCount,
        hasSchedulingProblem:
          critCount > 0 || m.totalActiveAllocationPercentage > 100,
      };
    });

    return {
      podId: pod.id,
      podCode: pod.code,
      podName: pod.name,
      description: pod.description,
      isActive: pod.isActive,
      lead: pod.lead,
      memberCount: memberRows.length,
      activeMemberCount: memberRows.filter((m) => m.isActive).length,
      totalScheduledShifts: memberRows.reduce((s, m) => s + m.scheduledShifts, 0),
      totalScheduledHours: Number(
        memberRows.reduce((s, m) => s + m.scheduledHours, 0).toFixed(2),
      ),
      coverageGapsCount: affectedScopes.reduce((s, sc) => s + sc.uncoveredSlots, 0),
      affectedScopes,
      members: memberRows,
      conflicts: podConflicts,
      criticalConflictCount: podConflicts.filter((c) => c.severity === "CRITICAL").length,
      warningConflictCount: podConflicts.filter((c) => c.severity === "WARNING").length,
    };
  });

  // Brand summaries
  const brandMap = new Map<string, ScopeMonthlySummary[]>();
  for (const s of scopeSummaries) {
    const arr = brandMap.get(s.brandId) ?? [];
    arr.push(s);
    brandMap.set(s.brandId, arr);
  }
  const brandSummaries: BrandMonthlySummary[] = [...brandMap.entries()]
    .map(([brandId, brandScopes]) => {
      const firstScope = scopeSourceMap.get(brandScopes[0]!.brandProcessId)!;
      const modes = new Set(brandScopes.map((s) => s.staffingMode));
      const staffingMode: BrandMonthlySummary["staffingMode"] = modes.has(StaffingMode.SHARED)
        ? "SHARED"
        : modes.has(StaffingMode.DEDICATED)
          ? "DEDICATED"
          : "UNCONFIGURED";

      const empMap = new Map<
        string,
        BrandMonthlySummary["assignedEmployees"][number]
      >();
      for (const sc of brandScopes) {
        for (const emp of sc.assignedEmployees) {
          let existing = empMap.get(emp.employeeId);
          if (!existing) {
            existing = {
              employeeId: emp.employeeId,
              employeeCode: emp.employeeCode,
              employeeName: emp.employeeName,
              podId: emp.podId,
              podName: emp.podName,
              processes: [],
              totalBrandAllocationPercentage: 0,
            };
            empMap.set(emp.employeeId, existing);
          }
          existing.processes.push({
            brandProcessId: sc.brandProcessId,
            processName: sc.processName,
            role: emp.role,
            allocationPercentage: emp.allocationPercentage,
          });
          existing.totalBrandAllocationPercentage += emp.allocationPercentage;
        }
      }

      const requiredSlots = brandScopes.reduce((s, sc) => s + sc.requiredSlots, 0);
      const coveredSlots = brandScopes.reduce((s, sc) => s + sc.coveredSlots, 0);
      const unresolvedConflicts = allConflicts.filter((c) => c.brandId === brandId);

      return {
        brandId,
        brandCode: firstScope.brandCode,
        brandName: brandScopes[0]!.brandName,
        description: firstScope.brandDescription,
        isActive: firstScope.engineInput.scope.brandIsActive,
        staffingMode,
        processCount: brandScopes.length,
        processes: brandScopes,
        assignedEmployees: [...empMap.values()].sort((a, b) =>
          a.employeeName.localeCompare(b.employeeName),
        ),
        timezones: [...new Set(brandScopes.map((s) => s.timezone))],
        missingRuleScopeCount: brandScopes.filter((s) => !s.hasWorkingRule).length,
        operatingDays: brandScopes.reduce((s, sc) => s + sc.operatingDays, 0),
        requiredSlots,
        coveredSlots,
        uncoveredSlots: Math.max(0, requiredSlots - coveredSlots),
        scheduledShifts: brandScopes.reduce((s, sc) => s + sc.scheduledShifts, 0),
        coveragePercentage:
          requiredSlots === 0 ? null : Math.round((coveredSlots * 100) / requiredSlots),
        criticalConflicts: unresolvedConflicts.filter((c) => c.severity === "CRITICAL").length,
        warningConflicts: unresolvedConflicts.filter((c) => c.severity === "WARNING").length,
        unresolvedConflicts,
      };
    })
    .sort((a, b) => a.brandName.localeCompare(b.brandName));

  // Process summaries
  const processMap = new Map<string, ScopeMonthlySummary[]>();
  for (const s of scopeSummaries) {
    const arr = processMap.get(s.processId) ?? [];
    arr.push(s);
    processMap.set(s.processId, arr);
  }
  const processSummaries: ProcessMonthlySummary[] = [...processMap.entries()]
    .map(([processId, procScopes]) => {
      const firstScope = scopeSourceMap.get(procScopes[0]!.brandProcessId)!;
      const empMap = new Map<
        string,
        ProcessMonthlySummary["assignedEmployees"][number]
      >();
      for (const sc of procScopes) {
        for (const emp of sc.assignedEmployees) {
          let existing = empMap.get(emp.employeeId);
          if (!existing) {
            existing = {
              employeeId: emp.employeeId,
              employeeCode: emp.employeeCode,
              employeeName: emp.employeeName,
              podId: emp.podId,
              podName: emp.podName,
              brands: [],
              totalProcessAllocationPercentage: 0,
            };
            empMap.set(emp.employeeId, existing);
          }
          existing.brands.push({
            brandProcessId: sc.brandProcessId,
            brandName: sc.brandName,
            role: emp.role,
            allocationPercentage: emp.allocationPercentage,
          });
          existing.totalProcessAllocationPercentage += emp.allocationPercentage;
        }
      }

      const dailyCoverage: ProcessMonthlySummary["dailyCoverage"] = [];
      const uncoveredOperatingDays: ProcessMonthlySummary["uncoveredOperatingDays"] = [];
      for (let d = 1; d <= daysInMonth; d += 1) {
        const dt = dayDate(year, month, d);
        const dateStr = rosterDateString(dt);
        const dayLabel = new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          timeZone: "UTC",
        }).format(dt);
        let operatingBrands = 0;
        let missingRuleBrands = 0;
        let req = 0;
        let sched = 0;
        let cov = 0;
        for (const sc of procScopes) {
          const day = sc.days.find((item) => item.date === dateStr);
          if (!day) continue;
          if (day.dayStatus === "CONFIGURATION_MISSING") missingRuleBrands += 1;
          if (day.operating) {
            operatingBrands += 1;
            req += day.requiredStaff;
            sched += day.scheduledStaff;
            cov += Math.min(day.requiredStaff, day.scheduledStaff);
            if (!day.covered) {
              uncoveredOperatingDays.push({
                date: dateStr,
                brandProcessId: sc.brandProcessId,
                brandName: sc.brandName,
                requiredStaff: day.requiredStaff,
                scheduledStaff: day.scheduledStaff,
                rosterId: sc.rosterId,
              });
            }
          }
        }
        dailyCoverage.push({
          date: dateStr,
          dayLabel,
          operatingBrands,
          missingRuleBrands,
          requiredStaff: req,
          scheduledStaff: sched,
          coveredStaff: cov,
        });
      }

      const requiredSlots = procScopes.reduce((s, sc) => s + sc.requiredSlots, 0);
      const coveredSlots = procScopes.reduce((s, sc) => s + sc.coveredSlots, 0);
      const relevantConflicts = allConflicts.filter((c) => c.processId === processId);

      return {
        processId,
        processCode: firstScope.processCode,
        processName: procScopes[0]!.processName,
        description: firstScope.processDescription,
        isActive: firstScope.engineInput.scope.processIsActive,
        brandCount: procScopes.length,
        brandScopes: procScopes,
        assignedEmployees: [...empMap.values()].sort((a, b) =>
          a.employeeName.localeCompare(b.employeeName),
        ),
        missingRuleScopeCount: procScopes.filter((s) => !s.hasWorkingRule).length,
        operatingDays: procScopes.reduce((s, sc) => s + sc.operatingDays, 0),
        uncoveredOperatingDays,
        dailyCoverage,
        requiredSlots,
        coveredSlots,
        uncoveredSlots: Math.max(0, requiredSlots - coveredSlots),
        scheduledShifts: procScopes.reduce((s, sc) => s + sc.scheduledShifts, 0),
        coveragePercentage:
          requiredSlots === 0 ? null : Math.round((coveredSlots * 100) / requiredSlots),
        criticalConflicts: relevantConflicts.filter((c) => c.severity === "CRITICAL").length,
        warningConflicts: relevantConflicts.filter((c) => c.severity === "WARNING").length,
        relevantConflicts,
      };
    })
    .sort((a, b) => a.processName.localeCompare(b.processName));

  // Calendar Days across the whole month
  const calendarDays: MonthlyCalendarDay[] = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = dayDate(year, month, d);
    const dateStr = rosterDateString(dt);
    const dayLabel = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      timeZone: "UTC",
    }).format(dt);

    const scopeStatuses: MonthlyCalendarDay["scopeStatuses"] = [];
    let operatingScopesCount = 0;
    let coveredScopesCount = 0;
    let uncoveredScopesCount = 0;
    let missingRuleScopesCount = 0;
    let holidayScopesCount = 0;
    let closedScopesCount = 0;
    let requiredStaff = 0;
    let scheduledStaff = 0;

    for (const sc of scopeSummaries) {
      const day = sc.days.find((item) => item.date === dateStr);
      if (!day) continue;
      if (day.dayStatus === "CONFIGURATION_MISSING") missingRuleScopesCount += 1;
      else if (day.dayStatus === "HOLIDAY") holidayScopesCount += 1;
      else if (day.dayStatus === "CLOSED") closedScopesCount += 1;
      else if (day.operating) {
        operatingScopesCount += 1;
        if (day.covered) coveredScopesCount += 1;
        else uncoveredScopesCount += 1;
      }
      requiredStaff += day.requiredStaff;
      scheduledStaff += day.scheduledStaff;

      scopeStatuses.push({
        brandProcessId: sc.brandProcessId,
        brandId: sc.brandId,
        brandName: sc.brandName,
        processId: sc.processId,
        processName: sc.processName,
        rosterId: sc.rosterId,
        dayStatus: day.dayStatus,
        requiredStaff: day.requiredStaff,
        scheduledStaff: day.scheduledStaff,
        covered: day.covered,
        holidayName: day.holidayName,
        startTime: day.startTime,
        endTime: day.endTime,
      });
    }

    const dayEntries: MonthlyCalendarDay["entries"] = [];
    for (const s of scopes) {
      if (!s.roster || s.roster.status === RosterStatus.ARCHIVED) continue;
      for (const e of s.roster.entries) {
        if (e.entryStatus === RosterEntryStatus.CANCELLED) continue;
        if (rosterDateString(e.shiftDate) !== dateStr) continue;
        const emp = empSummaryById.get(e.employeeId);
        dayEntries.push({
          id: e.id,
          rosterId: s.roster.id,
          employeeId: e.employeeId,
          employeeCode: emp?.employeeCode ?? "",
          employeeName: emp?.name ?? e.employeeNameSnapshot,
          podId: emp?.podId ?? null,
          podName: emp?.podName ?? null,
          brandProcessId: s.engineInput.scope.id,
          brandId: s.engineInput.scope.brandId,
          brandName: s.engineInput.scope.brandName,
          processId: s.engineInput.scope.processId,
          processName: s.engineInput.scope.processName,
          entryStatus: e.entryStatus,
          shiftStart: e.shiftStart.toISOString(),
          shiftEnd: e.shiftEnd.toISOString(),
          timezone: s.engineInput.scope.timezone,
          hours: entryHoursForScope(s.engineInput.rules, e),
        });
      }
    }

    const dayHolidays = allHolidays
      .filter((h) => rosterDateString(h.date) === dateStr)
      .map((h) => ({
        id: h.id,
        name: h.name,
        scope: h.scope,
        isMandatoryOff: h.isMandatoryOff,
      }));

    const dayConflicts = allConflicts.filter((c) => c.date === dateStr);

    calendarDays.push({
      date: dateStr,
      dayOfMonth: d,
      dayLabel,
      operatingScopesCount,
      coveredScopesCount,
      uncoveredScopesCount,
      missingRuleScopesCount,
      holidayScopesCount,
      closedScopesCount,
      requiredStaff,
      scheduledStaff,
      criticalConflicts: dayConflicts.filter((c) => c.severity === "CRITICAL").length,
      warningConflicts: dayConflicts.filter((c) => c.severity === "WARNING").length,
      scopeStatuses,
      entries: dayEntries.sort(
        (a, b) =>
          a.brandName.localeCompare(b.brandName) ||
          a.processName.localeCompare(b.processName) ||
          a.employeeName.localeCompare(b.employeeName),
      ),
      holidays: dayHolidays,
    });
  }

  const totalRequired = scopeSummaries.reduce((s, sc) => s + sc.requiredSlots, 0);
  const totalCovered = scopeSummaries.reduce((s, sc) => s + sc.coveredSlots, 0);
  const coveragePercentage =
    totalRequired === 0 ? null : Math.round((totalCovered * 100) / totalRequired);

  const activeAssignedEmployeeIds = new Set<string>();
  for (const sc of scopeSummaries) {
    for (const a of sc.assignedEmployees) {
      if (a.isActive) activeAssignedEmployeeIds.add(a.employeeId);
    }
  }

  const groupedConflicts = groupOperationalConflicts(allConflicts);
  const criticalConflicts = allConflicts.filter((c) => c.severity === "CRITICAL").length;
  const warningConflicts = allConflicts.filter((c) => c.severity === "WARNING").length;
  const infoConflicts = allConflicts.filter((c) => c.severity === "INFO").length;

  return {
    year,
    month,
    periodLabel,
    totals: {
      totalScopes: scopeSummaries.length,
      totalEmployees: employees.filter((e) => e.isActive).length,
      activeAssignedEmployees: activeAssignedEmployeeIds.size,
      activeBrands: brandSummaries.filter((b) => b.isActive).length,
      activeProcesses: processSummaries.filter((p) => p.isActive).length,
      activePods: podSummaries.filter((p) => p.isActive).length,
      totalScheduledShifts: scopeSummaries.reduce((s, sc) => s + sc.scheduledShifts, 0),
      requiredSlots: totalRequired,
      coveredSlots: totalCovered,
      uncoveredSlots: Math.max(0, totalRequired - totalCovered),
      coveragePercentage,
      coverageLabel: formatCoveragePercentage(coveragePercentage),
      operatingDays: scopeSummaries.reduce((s, sc) => s + sc.operatingDays, 0),
      coveredDays: scopeSummaries.reduce((s, sc) => s + sc.coveredDays, 0),
      missingRuleScopes: scopeSummaries.filter((s) => !s.hasWorkingRule).length,
      criticalConflicts,
      warningConflicts,
      infoConflicts,
      totalConflicts: allConflicts.length,
      groupedConflictsCount: groupedConflicts.length,
      rosterStatusCounts,
    },
    scopes: scopeSummaries,
    pods: podSummaries,
    brands: brandSummaries,
    processes: processSummaries,
    employees: employeeSummaries,
    calendarDays,
    conflicts: allConflicts,
    groupedConflicts,
  };
}
