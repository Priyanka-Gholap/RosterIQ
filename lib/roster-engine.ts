import {
  AssignmentRole,
  AssignmentStatus,
  DayOfWeek,
  HolidayScope,
  LeaveType,
  RequestStatus,
  RosterEntryStatus,
} from "@/generated/prisma/client";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export type RosterConflictSeverity = "CRITICAL" | "WARNING" | "INFO";

export type RosterConflictType =
  | "MISSING_WORKING_RULE"
  | "AMBIGUOUS_WORKING_RULE"
  | "INVALID_WORKING_DAY"
  | "INVALID_SHIFT_TIMING"
  | "INVALID_TIMEZONE"
  | "INACTIVE_BRAND_PROCESS"
  | "INSUFFICIENT_ASSIGNED_HEADCOUNT"
  | "EXCESS_ASSIGNED_HEADCOUNT"
  | "STAFFING_SHORTAGE"
  | "MAX_STAFFING_EXCEEDED"
  | "EMPLOYEE_INACTIVE"
  | "INVALID_ASSIGNMENT"
  | "APPROVED_LEAVE_CONFLICT"
  | "WEEKLY_OFF_CONFLICT"
  | "HOLIDAY_CONFLICT"
  | "EMPLOYEE_ALLOCATION_LIMIT"
  | "EMPLOYEE_CAPACITY_LIMIT"
  | "EMPLOYEE_OVERLAPPING_SHIFT"
  | "MINIMUM_REST_VIOLATION"
  | "MAX_CONSECUTIVE_DAYS"
  | "DUPLICATE_EMPLOYEE_ASSIGNMENT"
  | "COMPOFF_USAGE_INVALID"
  | "PUBLISHED_ROSTER_CONFLICT";

export interface RosterConflict {
  key: string;
  type: RosterConflictType;
  severity: RosterConflictSeverity;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  date: string | null;
  brandProcessId: string;
  brandName: string;
  processName: string;
  message: string;
  correctiveAction: string;
}

export interface RosterEmployee {
  id: string;
  employeeCode: string;
  name: string;
  isActive: boolean;
  joiningDate: Date | null;
  exitDate: Date | null;
  weeklyCapacityHours: number;
  podId: string | null;
  podName: string | null;
}

export interface RosterAssignment {
  id: string;
  employeeId: string;
  brandProcessId: string;
  role: AssignmentRole;
  status: AssignmentStatus;
  allocationPercentage: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  employee: RosterEmployee;
}

export interface RosterOperatingDay {
  dayOfWeek: DayOfWeek;
  isOperating: boolean;
  minStaffingOverride: number | null;
  workStartTimeOverride: Date | null;
  workEndTimeOverride: Date | null;
}

export interface RosterWorkingRule {
  id: string;
  isActive: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  workStartTime: Date;
  workEndTime: Date;
  crossesMidnight: boolean;
  dailyWorkingHours: number;
  minStaffing: number;
  maxStaffing: number | null;
  operatesOnSundays: boolean;
  operatesOnPublicHolidays: boolean;
  maxConsecutiveWorkDays: number;
  minRestHoursBetweenShift: number;
  operatingDays: RosterOperatingDay[];
}

export interface RosterHoliday {
  id: string;
  name: string;
  date: Date;
  scope: HolidayScope;
  brandId: string | null;
  brandProcessId: string | null;
  isMandatoryOff: boolean;
}

export interface RosterLeave {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  status: RequestStatus;
  startDate: Date;
  endDate: Date;
  isHalfDay: boolean;
  compOff: {
    id: string;
    employeeId: string;
    status: string;
    availableFrom: Date;
    expiresAt: Date | null;
    usedDate: Date | null;
    usedLeaveRequestId: string | null;
  } | null;
}

export interface RosterWeeklyOffPattern {
  id: string;
  employeeId: string;
  patternName: string | null;
  patternType: string;
  cycleWeeks: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  isActive: boolean;
  offDays: Array<{
    weekNumberInCycle: number;
    dayOfWeek: DayOfWeek;
    isFullDay: boolean;
  }>;
}

export interface RosterExistingEntry {
  id: string;
  rosterId: string;
  employeeId: string;
  brandProcessId: string | null;
  shiftDate: Date;
  shiftStart: Date;
  shiftEnd: Date;
  entryStatus: RosterEntryStatus;
  rosterStatus: string;
  allocationPercentage: number | null;
  workingHours?: number | null;
  minRestHoursBetweenShift?: number | null;
}

export interface RosterScope {
  id: string;
  brandId: string;
  brandName: string;
  brandIsActive: boolean;
  processId: string;
  processName: string;
  processIsActive: boolean;
  isActive: boolean;
  staffingMode: string;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
}

export interface RosterEngineInput {
  year: number;
  month: number;
  scope: RosterScope;
  rules: RosterWorkingRule[];
  assignments: RosterAssignment[];
  holidays: RosterHoliday[];
  leaves: RosterLeave[];
  weeklyOffPatterns: RosterWeeklyOffPattern[];
  existingEntries: RosterExistingEntry[];
}

export interface RosterEntryDraft {
  employeeId: string;
  brandId: string;
  processId: string;
  brandProcessId: string;
  assignmentId: string;
  shiftDate: Date;
  shiftStart: Date;
  shiftEnd: Date;
  entryStatus: RosterEntryStatus;
  isOverride: boolean;
  notes: string | null;
  employeeNameSnapshot: string;
  brandNameSnapshot: string;
  processNameSnapshot: string;
}

export interface RosterDaySummary {
  date: string;
  brandProcessId: string;
  brandName: string;
  processName: string;
  dayLabel: string;
  operating: boolean;
  dayStatus: "OPERATING" | "CLOSED" | "HOLIDAY" | "CONFIGURATION_MISSING";
  startTime: string | null;
  endTime: string | null;
  holidayName: string | null;
  requiredStaff: number;
  scheduledStaff: number;
  covered: boolean;
}

export interface RosterFairnessSummary {
  scheduledEmployees: number;
  minShiftsPerEmployee: number;
  maxShiftsPerEmployee: number;
  shiftSpread: number;
  undesirableShiftsTotal: number;
  minUndesirablePerEmployee: number;
  maxUndesirablePerEmployee: number;
  undesirableSpread: number;
}

export interface RosterAnalysis {
  conflicts: RosterConflict[];
  days: RosterDaySummary[];
  totalEmployees: number;
  totalScheduledShifts: number;
  workingDays: number;
  coveredDays: number;
  coveragePercentage: number | null;
  requiredSlots: number;
  coveredSlots: number;
  fairness?: RosterFairnessSummary;
}

import { formatCoveragePercentage } from "@/lib/coverage";
export { formatCoveragePercentage };

interface DayContext {
  date: Date;
  dateString: string;
  rule: RosterWorkingRule | null;
  scheduledHours: number | null;
  operating: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  closedStatus: "CLOSED" | "HOLIDAY" | null;
  requiredStaff: number;
  startTime: string | null;
  endTime: string | null;
  shiftStart: Date | null;
  shiftEnd: Date | null;
}

interface Candidate {
  employee: RosterEmployee;
  assignments: RosterAssignment[];
  assignment: RosterAssignment;
  allocationPercentage: number;
}

function dayDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

export function rosterDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, amount: number): Date {
  return new Date(date.getTime() + amount * DAY_MS);
}

function startOfWeek(date: Date): Date {
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  return addDays(date, -mondayOffset);
}

function cycleWeekForDate(pattern: RosterWeeklyOffPattern, date: Date): number {
  const patternWeek = startOfWeek(pattern.effectiveFrom).getTime();
  const currentWeek = startOfWeek(dayDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())).getTime();
  const weekOffset = Math.floor((currentWeek - patternWeek) / (7 * DAY_MS));
  return ((weekOffset % pattern.cycleWeeks) + pattern.cycleWeeks) % pattern.cycleWeeks + 1;
}

function enumDayOfWeek(date: Date): DayOfWeek {
  const days = [
    DayOfWeek.SUNDAY,
    DayOfWeek.MONDAY,
    DayOfWeek.TUESDAY,
    DayOfWeek.WEDNESDAY,
    DayOfWeek.THURSDAY,
    DayOfWeek.FRIDAY,
    DayOfWeek.SATURDAY,
  ];
  return days[date.getUTCDay()] ?? DayOfWeek.MONDAY;
}

function timeMinutes(value: Date): number {
  return value.getUTCHours() * 60 + value.getUTCMinutes();
}

function partsInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

export function localDateTimeToUtc(
  dateString: string,
  minutes: number,
  timeZone: string,
): Date | null {
  try {
    const [year, month, day] = dateString.split("-").map(Number);
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    const intendedUtc = Date.UTC(year, month - 1, day, hour, minute);
    let guess = intendedUtc;

    for (let iteration = 0; iteration < 5; iteration += 1) {
      const local = partsInTimeZone(new Date(guess), timeZone);
      const representedUtc = Date.UTC(
        local.year,
        local.month - 1,
        local.day,
        local.hour,
        local.minute,
        local.second,
      );
      const nextGuess = intendedUtc - (representedUtc - guess);
      if (nextGuess === guess) break;
      guess = nextGuess;
    }

    const result = new Date(guess);
    const local = partsInTimeZone(result, timeZone);
    if (
      local.year !== year ||
      local.month !== month ||
      local.day !== day ||
      local.hour !== hour ||
      local.minute !== minute
    ) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

export function weeklyOffAppliesOnDate(
  pattern: RosterWeeklyOffPattern,
  date: Date,
): boolean {
  const day = dayDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  if (!pattern.isActive || day < pattern.effectiveFrom) return false;
  if (pattern.effectiveTo && day > pattern.effectiveTo) return false;
  if (pattern.cycleWeeks < 1) return false;

  const cycleWeek = cycleWeekForDate(pattern, day);
  const weekday = enumDayOfWeek(day);

  return pattern.offDays.some(
    (offDay) =>
      offDay.weekNumberInCycle === cycleWeek && offDay.dayOfWeek === weekday,
  );
}

export function intervalsOverlap(
  leftStart: Date,
  leftEnd: Date,
  rightStart: Date,
  rightEnd: Date,
): boolean {
  return leftStart.getTime() < rightEnd.getTime() && rightStart.getTime() < leftEnd.getTime();
}

function dateRangeIntersectsShift(
  startDate: Date,
  endDate: Date,
  shiftStart: Date,
  shiftEnd: Date,
  timeZone: string,
): boolean {
  const first = rosterDateString(startDate);
  const dayAfterEnd = rosterDateString(addDays(endDate, 1));
  const rangeStart = localDateTimeToUtc(first, 0, timeZone);
  const rangeEnd = localDateTimeToUtc(dayAfterEnd, 0, timeZone);
  if (!rangeStart || !rangeEnd) return false;
  return intervalsOverlap(rangeStart, rangeEnd, shiftStart, shiftEnd);
}

function activeOnDate(from: Date, to: Date | null, date: Date): boolean {
  const day = dayDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  return from <= day && (!to || to >= day);
}

function applicableHolidays(input: RosterEngineInput, date: Date): RosterHoliday[] {
  const dateString = rosterDateString(date);
  return input.holidays.filter((holiday) => {
    if (rosterDateString(holiday.date) !== dateString) return false;
    if (holiday.scope === HolidayScope.COMPANY_WIDE) return true;
    if (holiday.scope === HolidayScope.BRAND) {
      return holiday.brandId === input.scope.brandId;
    }
    return holiday.brandProcessId === input.scope.id;
  });
}

function isCompOffLeaveValid(leave: RosterLeave): boolean {
  return Boolean(
    leave.leaveType === LeaveType.COMP_OFF &&
      !leave.isHalfDay &&
      rosterDateString(leave.startDate) === rosterDateString(leave.endDate) &&
      leave.compOff &&
      leave.compOff.employeeId === leave.employeeId &&
      leave.compOff.status === "USED" &&
      leave.compOff.usedLeaveRequestId === leave.id &&
      leave.compOff.usedDate &&
      rosterDateString(leave.compOff.usedDate) === rosterDateString(leave.startDate) &&
      rosterDateString(leave.startDate) >= rosterDateString(leave.compOff.availableFrom) &&
      (!leave.compOff.expiresAt || rosterDateString(leave.endDate) <= rosterDateString(leave.compOff.expiresAt)),
  );
}

function timeText(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function createConflict(
  input: RosterEngineInput,
  type: RosterConflictType,
  severity: RosterConflictSeverity,
  date: string | null,
  message: string,
  correctiveAction: string,
  employee?: RosterEmployee,
): RosterConflict {
  const key = [type, date ?? "period", employee?.id ?? "scope", message].join(":");
  return {
    key,
    type,
    severity,
    employeeId: employee?.id ?? null,
    employeeName: employee?.name ?? null,
    employeeCode: employee?.employeeCode ?? null,
    date,
    brandProcessId: input.scope.id,
    brandName: input.scope.brandName,
    processName: input.scope.processName,
    message,
    correctiveAction,
  };
}

function uniqueConflicts(conflicts: RosterConflict[]): RosterConflict[] {
  const unique = new Map<string, RosterConflict>();
  for (const conflict of conflicts) unique.set(conflict.key, conflict);
  return [...unique.values()].sort((a, b) => {
    const severityRank = { CRITICAL: 0, WARNING: 1, INFO: 2 };
    return (
      severityRank[a.severity] - severityRank[b.severity] ||
      (a.date ?? "").localeCompare(b.date ?? "") ||
      a.type.localeCompare(b.type) ||
      (a.employeeName ?? "").localeCompare(b.employeeName ?? "")
    );
  });
}

function buildDayContexts(input: RosterEngineInput): {
  contexts: DayContext[];
  conflicts: RosterConflict[];
} {
  const conflicts: RosterConflict[] = [];
  const contexts: DayContext[] = [];
  const start = dayDate(input.year, input.month, 1);
  const dayCount = new Date(Date.UTC(input.year, input.month, 0)).getUTCDate();
  const timeZoneValid = (() => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: input.scope.timezone }).format(start);
      return true;
    } catch {
      return false;
    }
  })();

  if (!timeZoneValid) {
    conflicts.push(
      createConflict(
        input,
        "INVALID_TIMEZONE",
        "CRITICAL",
        null,
        `The Brand–Process timezone “${input.scope.timezone}” is invalid.`,
        "Set a valid IANA timezone on the Brand–Process configuration.",
      ),
    );
  }

  if (!input.scope.isActive || !input.scope.brandIsActive || !input.scope.processIsActive) {
    conflicts.push(
      createConflict(
        input,
        "INACTIVE_BRAND_PROCESS",
        "CRITICAL",
        null,
        "The selected Brand–Process configuration, Brand, or Process is inactive.",
        "Activate the Brand, Process, and Brand–Process configuration before generating a roster.",
      ),
    );
  }

  for (let day = 1; day <= dayCount; day += 1) {
    const date = dayDate(input.year, input.month, day);
    const dateString = rosterDateString(date);
    const rules = input.rules.filter(
      (rule) => rule.isActive && activeOnDate(rule.effectiveFrom, rule.effectiveTo, date),
    );
    const holidays = applicableHolidays(input, date);
    const holidayTargets = new Map<string, RosterHoliday[]>();
    for (const item of holidays) {
      const target = `${item.scope}:${item.brandId ?? ""}:${item.brandProcessId ?? ""}`;
      const group = holidayTargets.get(target) ?? [];
      group.push(item);
      holidayTargets.set(target, group);
    }
    for (const targetHolidays of holidayTargets.values()) {
      const mandatoryPolicies = new Set(targetHolidays.map((item) => item.isMandatoryOff));
      const names = new Set<string>();
      for (const item of targetHolidays) {
        if (names.has(item.name)) {
          conflicts.push(
            createConflict(
              input,
              "HOLIDAY_CONFLICT",
              "CRITICAL",
              dateString,
              `Duplicate holiday records named “${item.name}” apply to ${dateString} at the same scope.`,
              "Remove or correct the duplicate holiday record before publishing.",
            ),
          );
          break;
        }
        names.add(item.name);
      }
      if (mandatoryPolicies.size > 1) {
        conflicts.push(
          createConflict(
            input,
            "HOLIDAY_CONFLICT",
            "CRITICAL",
            dateString,
            "Holiday records at the same scope disagree about whether the date is mandatory off.",
            "Resolve the conflicting holiday policies before publishing.",
          ),
        );
      }
    }

    if (rules.length === 0) {
      conflicts.push(
        createConflict(
          input,
          "MISSING_WORKING_RULE",
          "CRITICAL",
          dateString,
          `No active Working Rule covers ${dateString} for this Brand–Process.`,
          "Add or extend an active Working Rule before publishing this roster.",
        ),
      );
      contexts.push({
        date,
        dateString,
        rule: null,
        scheduledHours: null,
        operating: false,
        isHoliday: holidays.length > 0,
        holidayName: holidays.map((item) => item.name).join(", ") || null,
        closedStatus: "CLOSED",
        requiredStaff: 0,
        startTime: null,
        endTime: null,
        shiftStart: null,
        shiftEnd: null,
      });
      continue;
    }

    if (rules.length > 1) {
      conflicts.push(
        createConflict(
          input,
          "AMBIGUOUS_WORKING_RULE",
          "CRITICAL",
          dateString,
          `More than one active Working Rule covers ${dateString}.`,
          "Resolve the overlapping effective dates so exactly one active rule applies.",
        ),
      );
      contexts.push({
        date,
        dateString,
        rule: null,
        scheduledHours: null,
        operating: false,
        isHoliday: holidays.length > 0,
        holidayName: holidays.map((item) => item.name).join(", ") || null,
        closedStatus: "CLOSED",
        requiredStaff: 0,
        startTime: null,
        endTime: null,
        shiftStart: null,
        shiftEnd: null,
      });
      continue;
    }

    const rule = rules[0]!;
    const weekday = enumDayOfWeek(date);
    const operatingDay = rule.operatingDays.find((item) => item.dayOfWeek === weekday);

    const activeAssignmentsByEmployee = new Map<string, RosterAssignment[]>();
    for (const assignment of input.assignments) {
      if (
        assignment.brandProcessId !== input.scope.id ||
        assignment.status !== AssignmentStatus.ACTIVE ||
        !activeOnDate(assignment.effectiveFrom, assignment.effectiveTo, date)
      ) {
        continue;
      }
      const group = activeAssignmentsByEmployee.get(assignment.employeeId) ?? [];
      group.push(assignment);
      activeAssignmentsByEmployee.set(assignment.employeeId, group);
    }
    for (const assignments of activeAssignmentsByEmployee.values()) {
      if (assignments.length > 1) {
        conflicts.push(
          createConflict(
            input,
            "DUPLICATE_EMPLOYEE_ASSIGNMENT",
            "CRITICAL",
            dateString,
            "Employee has multiple overlapping active assignments for this Brand–Process and date.",
            "End or correct the duplicate Employee Assignment records before generating a valid roster.",
            assignments[0]!.employee,
          ),
        );
      }
    }
    if (!operatingDay) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_WORKING_DAY",
          "CRITICAL",
          dateString,
          `The active Working Rule has no ${weekday} configuration.`,
          "Configure all seven weekdays in the active Working Rule.",
        ),
      );
    }

    const sundayDisabled = weekday === DayOfWeek.SUNDAY && !rule.operatesOnSundays;
    if (operatingDay?.isOperating && sundayDisabled) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_WORKING_DAY",
          "CRITICAL",
          dateString,
          "Sunday is marked as an operating day while Sunday operation is disabled.",
          "Align the Sunday operating-day setting with the Working Rule.",
        ),
      );
    }
    const holidayClosed = holidays.some((item) => item.isMandatoryOff) ||
      (holidays.length > 0 && !rule.operatesOnPublicHolidays);
    const requiredStaff = operatingDay?.minStaffingOverride ?? rule.minStaffing;
    if (rule.maxStaffing !== null && requiredStaff > rule.maxStaffing) {
      conflicts.push(
        createConflict(
          input,
          "MAX_STAFFING_EXCEEDED",
          "CRITICAL",
          dateString,
          `Required staffing ${requiredStaff} exceeds the Working Rule maximum of ${rule.maxStaffing}.`,
          "Correct the minimum/maximum staffing configuration for this operating day.",
        ),
      );
    }
    const scopeIsActive = input.scope.isActive && input.scope.brandIsActive && input.scope.processIsActive;
    const isOperating = Boolean(operatingDay?.isOperating) && !sundayDisabled && !holidayClosed && scopeIsActive;
    const startMinutes = timeMinutes(operatingDay?.workStartTimeOverride ?? rule.workStartTime);
    const endMinutes = timeMinutes(operatingDay?.workEndTimeOverride ?? rule.workEndTime);
    const startTime = timeText(startMinutes);
    const endTime = timeText(endMinutes);
    const shiftStart = localDateTimeToUtc(dateString, startMinutes, input.scope.timezone);
    const endDate = rule.crossesMidnight ? addDays(date, 1) : date;
    const shiftEnd = localDateTimeToUtc(rosterDateString(endDate), endMinutes, input.scope.timezone);
    const durationMs = shiftStart && shiftEnd ? shiftEnd.getTime() - shiftStart.getTime() : 0;
    const scheduledHours = dailyWorkingHoursForDay(rule, operatingDay);
    const validShift = Boolean(
      shiftStart &&
        shiftEnd &&
        durationMs > 0 &&
        durationMs <= 24 * HOUR_MS &&
        durationMs >= scheduledHours * HOUR_MS &&
        (rule.crossesMidnight || endMinutes > startMinutes),
    );

    if (isOperating && !validShift) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_SHIFT_TIMING",
          "CRITICAL",
          dateString,
          `The configured shift for ${dateString} has an invalid time range, is shorter than ${scheduledHours} configured daily hours, or falls in a timezone gap.`,
          "Correct the Working Rule times, daily hours, overnight setting, or timezone.",
        ),
      );
    }

    const closedStatus = holidayClosed ? "HOLIDAY" : "CLOSED";
    contexts.push({
      date,
      dateString,
      rule,
      scheduledHours,
      operating: isOperating && validShift && timeZoneValid,
      isHoliday: holidays.length > 0,
      holidayName: holidays.map((item) => item.name).join(", ") || null,
      closedStatus: isOperating ? null : closedStatus,
      requiredStaff: isOperating ? requiredStaff : 0,
      startTime,
      endTime,
      shiftStart: validShift ? shiftStart : null,
      shiftEnd: validShift ? shiftEnd : null,
    });
  }

  return { contexts, conflicts };
}

function getDayTouchedByInterval(start: Date, end: Date, timeZone: string): Date[] {
  const first = partsInTimeZone(start, timeZone);
  const last = partsInTimeZone(new Date(end.getTime() - 1), timeZone);
  const firstDate = dayDate(first.year, first.month, first.day);
  const lastDate = dayDate(last.year, last.month, last.day);
  const days: Date[] = [];
  for (let current = firstDate; current <= lastDate; current = addDays(current, 1)) {
    days.push(current);
  }
  return days;
}

function leaveForShift(
  input: RosterEngineInput,
  employeeId: string,
  shiftStart: Date,
  shiftEnd: Date,
): RosterLeave | undefined {
  return input.leaves.find((leave) => {
    return (
      leave.employeeId === employeeId &&
      leave.status === RequestStatus.APPROVED &&
      dateRangeIntersectsShift(
        leave.startDate,
        leave.endDate,
        shiftStart,
        shiftEnd,
        input.scope.timezone,
      )
    );
  });
}

function weeklyOffForShift(
  input: RosterEngineInput,
  employeeId: string,
  shiftStart: Date,
  shiftEnd: Date,
): RosterWeeklyOffPattern | undefined {
  let days: Date[];
  try {
    days = getDayTouchedByInterval(shiftStart, shiftEnd, input.scope.timezone);
  } catch {
    return undefined;
  }
  return input.weeklyOffPatterns.find(
    (pattern) =>
      pattern.employeeId === employeeId &&
      days.some((date) => weeklyOffAppliesOnDate(pattern, date)),
  );
}

function partialWeeklyOffForShift(
  input: RosterEngineInput,
  pattern: RosterWeeklyOffPattern,
  shiftStart: Date,
  shiftEnd: Date,
): boolean {
  try {
    return getDayTouchedByInterval(shiftStart, shiftEnd, input.scope.timezone).some((date) =>
      weeklyOffAppliesOnDate(pattern, date) &&
      pattern.offDays.some((offDay) =>
        offDay.weekNumberInCycle === cycleWeekForDate(pattern, date) &&
        offDay.dayOfWeek === enumDayOfWeek(date) &&
        !offDay.isFullDay,
      ),
    );
  } catch {
    return false;
  }
}

function assignmentsForDate(
  input: RosterEngineInput,
  employeeId: string,
  date: Date,
): RosterAssignment[] {
  return input.assignments.filter(
    (assignment) =>
      assignment.employeeId === employeeId &&
      assignment.brandProcessId === input.scope.id &&
      assignment.status === AssignmentStatus.ACTIVE &&
      activeOnDate(assignment.effectiveFrom, assignment.effectiveTo, date),
  );
}

function getCandidates(input: RosterEngineInput, date: Date): Candidate[] {
  const byEmployee = new Map<string, RosterAssignment[]>();
  for (const assignment of input.assignments) {
    if (
      assignment.brandProcessId !== input.scope.id ||
      assignment.status !== AssignmentStatus.ACTIVE ||
      !activeOnDate(assignment.effectiveFrom, assignment.effectiveTo, date) ||
      !assignment.employee.isActive ||
      (assignment.employee.joiningDate && date < assignment.employee.joiningDate) ||
      (assignment.employee.exitDate && date > assignment.employee.exitDate)
    ) {
      continue;
    }
    const entries = byEmployee.get(assignment.employeeId) ?? [];
    entries.push(assignment);
    byEmployee.set(assignment.employeeId, entries);
  }

  return [...byEmployee.values()].map((assignments) => {
    const sorted = [...assignments].sort((a, b) => {
      const roleRank = (role: AssignmentRole) =>
        role === AssignmentRole.PRIMARY ? 0 : role === AssignmentRole.SECONDARY ? 1 : 2;
      return roleRank(a.role) - roleRank(b.role) || a.id.localeCompare(b.id);
    });
    return {
      employee: sorted[0]!.employee,
      assignments: sorted,
      assignment: sorted[0]!,
      allocationPercentage: Math.min(
        100,
        sorted.reduce((sum, assignment) => sum + assignment.allocationPercentage, 0),
      ),
    };
  });
}

function applicableBlock(
  input: RosterEngineInput,
  candidate: Candidate,
  context: DayContext,
): { status: RosterEntryStatus; type: RosterConflictType; message: string } | null {
  if (!context.shiftStart || !context.shiftEnd) return null;
  const leave = leaveForShift(input, candidate.employee.id, context.shiftStart, context.shiftEnd);
  if (leave) {
    const compOffValid = isCompOffLeaveValid(leave);
    return {
      status: leave.leaveType === LeaveType.COMP_OFF
        ? RosterEntryStatus.COMP_OFF
        : RosterEntryStatus.LEAVE,
      type: leave.leaveType === LeaveType.COMP_OFF && !compOffValid
        ? "COMPOFF_USAGE_INVALID"
        : "APPROVED_LEAVE_CONFLICT",
      message: leave.leaveType === LeaveType.COMP_OFF
        ? compOffValid
          ? "Employee has approved Comp-Off leave that overlaps this shift."
          : "Approved Comp-Off leave is missing a matching USED Comp-Off credit."
        : "Employee has approved leave that overlaps this shift.",
    };
  }
  const weeklyOff = weeklyOffForShift(input, candidate.employee.id, context.shiftStart, context.shiftEnd);
  if (weeklyOff) {
    return {
      status: RosterEntryStatus.WEEKLY_OFF,
      type: "WEEKLY_OFF_CONFLICT",
      message: `Employee is unavailable under weekly-off pattern ${weeklyOff.patternName ?? weeklyOff.id}.`,
    };
  }
  return null;
}

function intervalHours(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / HOUR_MS;
}

function dailyWorkingHoursForDay(
  rule: Pick<RosterWorkingRule, "dailyWorkingHours" | "crossesMidnight" | "workStartTime" | "workEndTime">,
  operatingDay: RosterOperatingDay | undefined,
): number {
  const hasTimeOverride = Boolean(
    operatingDay?.workStartTimeOverride || operatingDay?.workEndTimeOverride,
  );
  if (!hasTimeOverride) return rule.dailyWorkingHours;

  const startMinutes = timeMinutes(operatingDay?.workStartTimeOverride ?? rule.workStartTime);
  const endMinutes = timeMinutes(operatingDay?.workEndTimeOverride ?? rule.workEndTime);
  const durationMinutes = endMinutes - startMinutes + (rule.crossesMidnight ? 24 * 60 : 0);
  if (durationMinutes <= 0 || durationMinutes > 24 * 60) return rule.dailyWorkingHours;
  return durationMinutes / 60;
}

export function dailyWorkingHoursForDate(
  rule: Pick<RosterWorkingRule, "dailyWorkingHours" | "operatingDays" | "crossesMidnight" | "workStartTime" | "workEndTime">,
  date: Date,
): number {
  const operatingDay = rule.operatingDays.find((item) => item.dayOfWeek === enumDayOfWeek(date));
  return dailyWorkingHoursForDay(rule, operatingDay);
}

function hoursForEntry(
  input: RosterEngineInput,
  entry: {
    brandProcessId: string | null;
    shiftDate: Date;
    shiftStart: Date;
    shiftEnd: Date;
    workingHours?: number | null;
  },
): number {
  if (entry.brandProcessId === input.scope.id) {
    const applicableRules = input.rules.filter(
      (rule) => rule.isActive && activeOnDate(rule.effectiveFrom, rule.effectiveTo, entry.shiftDate),
    );
    if (applicableRules.length === 1) return dailyWorkingHoursForDate(applicableRules[0]!, entry.shiftDate);
  }
  return entry.workingHours ?? intervalHours(entry.shiftStart, entry.shiftEnd);
}

function weekKey(date: Date): string {
  return rosterDateString(startOfWeek(date));
}

function shiftEntriesForEmployee(
  employeeId: string,
  currentEntries: Array<Pick<RosterEntryDraft, "employeeId" | "shiftDate" | "shiftStart" | "shiftEnd" | "entryStatus" | "brandProcessId">>,
  externalEntries: RosterExistingEntry[],
): Array<{
  shiftDate: Date;
  shiftStart: Date;
  shiftEnd: Date;
  brandProcessId: string | null;
  workingHours?: number | null;
  minRestHoursBetweenShift?: number | null;
}> {
  const current = currentEntries
    .filter((entry) => entry.employeeId === employeeId && entry.entryStatus === RosterEntryStatus.SCHEDULED)
    .map((entry) => ({
      shiftDate: entry.shiftDate,
      shiftStart: entry.shiftStart,
      shiftEnd: entry.shiftEnd,
      brandProcessId: entry.brandProcessId,
    }));
  const external = externalEntries
    .filter((entry) => entry.employeeId === employeeId && entry.entryStatus === RosterEntryStatus.SCHEDULED)
    .map((entry) => ({
      shiftDate: entry.shiftDate,
      shiftStart: entry.shiftStart,
      shiftEnd: entry.shiftEnd,
      brandProcessId: entry.brandProcessId,
      workingHours: entry.workingHours,
      minRestHoursBetweenShift: entry.minRestHoursBetweenShift,
    }));
  return [...current, ...external];
}

function candidateFailure(
  input: RosterEngineInput,
  candidate: Candidate,
  context: DayContext,
  currentEntries: RosterEntryDraft[],
): string | null {
  const { employee } = candidate;
  const start = context.shiftStart;
  const end = context.shiftEnd;
  const rule = context.rule;
  if (!start || !end || !rule) return "Working Rule has no valid shift window.";

  if (!employee.isActive) return "Employee is inactive.";
  if (employee.joiningDate && context.date < employee.joiningDate) return "Employment has not started.";
  if (employee.exitDate && context.date > employee.exitDate) return "Employment ended before this shift.";

  const validAssignments = assignmentsForDate(input, employee.id, context.date);
  if (validAssignments.length === 0) return "No active assignment covers this Brand–Process and date.";
  if (validAssignments.length > 1) return "Multiple overlapping active assignments exist for this Brand–Process and date.";
  if (candidate.assignments.length > 1) return "Multiple overlapping active assignments exist for this Brand–Process and date.";

  const block = applicableBlock(input, candidate, context);
  if (block) {
    if (block.type === "COMPOFF_USAGE_INVALID") return block.message;
    return block.message;
  }

  const entries = shiftEntriesForEmployee(employee.id, currentEntries, input.existingEntries);
  const other = entries;
  if (other.some((entry) => intervalsOverlap(start, end, entry.shiftStart, entry.shiftEnd))) {
    return "Shift overlaps an existing roster assignment.";
  }

  for (const entry of other) {
    const restMs = entry.shiftEnd <= start
      ? start.getTime() - entry.shiftEnd.getTime()
      : end.getTime() <= entry.shiftStart.getTime()
        ? entry.shiftStart.getTime() - end.getTime()
        : Number.POSITIVE_INFINITY;
    const requiredRestHours = Math.max(rule.minRestHoursBetweenShift, entry.minRestHoursBetweenShift ?? 0);
    if (restMs < requiredRestHours * HOUR_MS) {
      return `Minimum ${requiredRestHours} hours of rest would be violated.`;
    }
  }

  const sameScopeEntries = entries.filter((entry) => entry.brandProcessId === input.scope.id);
  const targetWeekHours = sameScopeEntries
    .filter((entry) => weekKey(entry.shiftDate) === weekKey(context.date))
    .reduce((sum, entry) => sum + hoursForEntry(input, entry), 0);
  const totalWeekHours = entries
    .filter((entry) => weekKey(entry.shiftDate) === weekKey(context.date))
    .reduce((sum, entry) => sum + hoursForEntry(input, entry), 0);
  const maxTargetHours = employee.weeklyCapacityHours * candidate.allocationPercentage / 100;
  const shiftHours = context.scheduledHours ?? rule.dailyWorkingHours;
  if (targetWeekHours + shiftHours > maxTargetHours + 0.001) {
    return `The ${candidate.allocationPercentage}% assignment allocation is exhausted for this week.`;
  }
  if (totalWeekHours + shiftHours > employee.weeklyCapacityHours + 0.001) {
    return `The employee’s ${employee.weeklyCapacityHours}-hour weekly capacity would be exceeded.`;
  }

  const scheduledDays = new Set(
    entries.map((entry) => rosterDateString(entry.shiftDate)),
  );
  scheduledDays.add(context.dateString);
  let consecutive = 1;
  for (let offset = 1; offset <= rule.maxConsecutiveWorkDays; offset += 1) {
    if (scheduledDays.has(rosterDateString(addDays(context.date, -offset)))) consecutive += 1;
    else break;
  }
  for (let offset = 1; offset <= rule.maxConsecutiveWorkDays; offset += 1) {
    if (scheduledDays.has(rosterDateString(addDays(context.date, offset)))) consecutive += 1;
    else break;
  }
  if (consecutive > rule.maxConsecutiveWorkDays) {
    return `The ${rule.maxConsecutiveWorkDays}-day consecutive-work limit would be exceeded.`;
  }
  return null;
}

function failureConflictType(
  input: RosterEngineInput,
  candidate: Candidate,
  context: DayContext,
  reason: string,
): RosterConflictType {
  const normalized = reason.toLowerCase();
  if (normalized.includes("does not match a valid used credit") || normalized.includes("missing a matching used")) {
    return "COMPOFF_USAGE_INVALID";
  }
  if (normalized.includes("comp-off")) return "STAFFING_SHORTAGE";
  if (normalized.includes("approved leave")) return "STAFFING_SHORTAGE";
  if (normalized.includes("weekly-off")) return "STAFFING_SHORTAGE";
  if (normalized.includes("overlaps an existing roster assignment")) {
    const publishedOverlap = input.existingEntries.some(
      (entry) =>
        entry.employeeId === candidate.employee.id &&
        entry.rosterStatus === "PUBLISHED" &&
        entry.entryStatus === RosterEntryStatus.SCHEDULED &&
        context.shiftStart && context.shiftEnd &&
        intervalsOverlap(context.shiftStart, context.shiftEnd, entry.shiftStart, entry.shiftEnd),
    );
    return publishedOverlap ? "PUBLISHED_ROSTER_CONFLICT" : "EMPLOYEE_OVERLAPPING_SHIFT";
  }
  if (normalized.includes("rest")) return "MINIMUM_REST_VIOLATION";
  if (normalized.includes("allocation")) return "EMPLOYEE_ALLOCATION_LIMIT";
  if (normalized.includes("capacity")) return "EMPLOYEE_CAPACITY_LIMIT";
  if (normalized.includes("consecutive")) return "MAX_CONSECUTIVE_DAYS";
  if (normalized.includes("inactive")) return "EMPLOYEE_INACTIVE";
  if (normalized.includes("assignment")) return "INVALID_ASSIGNMENT";
  return "STAFFING_SHORTAGE";
}

function markerEntry(
  input: RosterEngineInput,
  candidate: Candidate,
  context: DayContext,
  status: RosterEntryStatus,
): RosterEntryDraft {
  const shiftStart = context.shiftStart ?? localDateTimeToUtc(context.dateString, 0, input.scope.timezone) ?? context.date;
  const shiftEnd = context.shiftEnd ?? shiftStart;
  return {
    employeeId: candidate.employee.id,
    brandId: input.scope.brandId,
    processId: input.scope.processId,
    brandProcessId: input.scope.id,
    assignmentId: candidate.assignment.id,
    shiftDate: context.date,
    shiftStart,
    shiftEnd,
    entryStatus: status,
    isOverride: false,
    notes: null,
    employeeNameSnapshot: candidate.employee.name,
    brandNameSnapshot: input.scope.brandName,
    processNameSnapshot: input.scope.processName,
  };
}

function isWeekendDate(date: Date): boolean {
  const dow = date.getUTCDay();
  return dow === 0 || dow === 6;
}

function isUndesirableContext(context: Pick<DayContext, "date" | "rule" | "isHoliday">): boolean {
  return isWeekendDate(context.date) || Boolean(context.rule?.crossesMidnight) || context.isHoliday;
}

function computeFairnessSummary(
  entries: RosterEntryDraft[],
  contexts: DayContext[],
  totalActiveEmployees: number,
): RosterFairnessSummary {
  const scheduled = entries.filter((e) => e.entryStatus === RosterEntryStatus.SCHEDULED);
  if (scheduled.length === 0) {
    return {
      scheduledEmployees: 0,
      minShiftsPerEmployee: 0,
      maxShiftsPerEmployee: 0,
      shiftSpread: 0,
      undesirableShiftsTotal: 0,
      minUndesirablePerEmployee: 0,
      maxUndesirablePerEmployee: 0,
      undesirableSpread: 0,
    };
  }
  const contextByDate = new Map(contexts.map((c) => [c.dateString, c]));
  const shiftsByEmp = new Map<string, number>();
  const undesirableByEmp = new Map<string, number>();
  let undesirableTotal = 0;

  for (const entry of scheduled) {
    shiftsByEmp.set(entry.employeeId, (shiftsByEmp.get(entry.employeeId) ?? 0) + 1);
    const dateStr = rosterDateString(entry.shiftDate);
    const ctx = contextByDate.get(dateStr);
    const isUndesirable = ctx
      ? isUndesirableContext(ctx)
      : isWeekendDate(entry.shiftDate);
    if (isUndesirable) {
      undesirableTotal += 1;
      undesirableByEmp.set(entry.employeeId, (undesirableByEmp.get(entry.employeeId) ?? 0) + 1);
    } else if (!undesirableByEmp.has(entry.employeeId)) {
      undesirableByEmp.set(entry.employeeId, 0);
    }
  }

  const shiftCounts = [...shiftsByEmp.values()];
  // Include zero-shift active employees only if scheduledEmployees < totalActiveEmployees?
  // Report spread across scheduled employees, and if active unassigned exist we still keep min across scheduled.
  const minShifts = shiftCounts.length ? Math.min(...shiftCounts) : 0;
  const maxShifts = shiftCounts.length ? Math.max(...shiftCounts) : 0;
  const undCounts = [...undesirableByEmp.values()];
  const minUnd = undCounts.length ? Math.min(...undCounts) : 0;
  const maxUnd = undCounts.length ? Math.max(...undCounts) : 0;

  void totalActiveEmployees;
  return {
    scheduledEmployees: shiftsByEmp.size,
    minShiftsPerEmployee: minShifts,
    maxShiftsPerEmployee: maxShifts,
    shiftSpread: maxShifts - minShifts,
    undesirableShiftsTotal: undesirableTotal,
    minUndesirablePerEmployee: minUnd,
    maxUndesirablePerEmployee: maxUnd,
    undesirableSpread: maxUnd - minUnd,
  };
}

function makeAnalysis(
  input: RosterEngineInput,
  contexts: DayContext[],
  entries: RosterEntryDraft[],
  conflicts: RosterConflict[],
): RosterAnalysis {
  const scheduled = entries.filter((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED);
  const days = contexts.map((context) => {
    const scheduledStaff = scheduled.filter(
      (entry) => rosterDateString(entry.shiftDate) === context.dateString,
    ).length;
    const dayStatus: RosterDaySummary["dayStatus"] = !context.rule
      ? "CONFIGURATION_MISSING"
      : context.closedStatus === "HOLIDAY"
        ? "HOLIDAY"
        : context.operating
          ? "OPERATING"
          : "CLOSED";
    return {
      date: context.dateString,
      brandProcessId: input.scope.id,
      brandName: input.scope.brandName,
      processName: input.scope.processName,
      dayLabel: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(context.date),
      operating: context.operating,
      dayStatus,
      startTime: context.startTime,
      endTime: context.endTime,
      holidayName: context.holidayName,
      requiredStaff: context.requiredStaff,
      scheduledStaff,
      covered: context.operating && scheduledStaff >= context.requiredStaff,
    };
  });
  const operatingDays = days.filter((day) => day.operating);
  const requiredSlots = operatingDays.reduce((sum, day) => sum + day.requiredStaff, 0);
  const coveredSlots = operatingDays.reduce(
    (sum, day) => sum + Math.min(day.requiredStaff, day.scheduledStaff),
    0,
  );
  const coveredDays = operatingDays.filter((day) => day.covered).length;
  const monthStart = dayDate(input.year, input.month, 1);
  const monthEnd = dayDate(input.year, input.month, new Date(Date.UTC(input.year, input.month, 0)).getUTCDate());
  const totalEmployees = new Set(
    input.assignments
      .filter((assignment) =>
        assignment.brandProcessId === input.scope.id &&
        assignment.status === AssignmentStatus.ACTIVE &&
        assignment.employee.isActive &&
        assignment.effectiveFrom <= monthEnd &&
        (!assignment.effectiveTo || assignment.effectiveTo >= monthStart) &&
        (!assignment.employee.joiningDate || assignment.employee.joiningDate <= monthEnd) &&
        (!assignment.employee.exitDate || assignment.employee.exitDate >= monthStart),
      )
      .map((assignment) => assignment.employeeId),
  ).size;
  return {
    conflicts: uniqueConflicts(conflicts),
    days,
    totalEmployees,
    totalScheduledShifts: scheduled.length,
    workingDays: operatingDays.length,
    coveredDays,
    coveragePercentage: requiredSlots === 0 ? null : Math.round((coveredSlots * 100) / requiredSlots),
    requiredSlots,
    coveredSlots,
    fairness: computeFairnessSummary(entries, contexts, totalEmployees),
  };
}

export function generateMonthlyRoster(
  input: RosterEngineInput,
  options: { dateFilter?: string } = {},
): {
  entries: RosterEntryDraft[];
  analysis: RosterAnalysis;
  employees: Array<Pick<RosterEmployee, "id" | "employeeCode" | "name" | "podId" | "podName">>;
} {
  const built = buildDayContexts(input);
  const contexts = options.dateFilter
    ? built.contexts.filter((context) => context.dateString === options.dateFilter)
    : built.contexts;
  const conflicts = built.conflicts;
  const activeEmployees = new Map<string, RosterEmployee>();
  for (const assignment of input.assignments) {
    if (assignment.brandProcessId === input.scope.id) {
      activeEmployees.set(assignment.employee.id, assignment.employee);
    }
  }
  const monthStart = dayDate(input.year, input.month, 1);
  const monthEnd = dayDate(input.year, input.month, new Date(Date.UTC(input.year, input.month, 0)).getUTCDate());
  const diagnosedIneligible = new Set<string>();
  for (const assignment of input.assignments) {
    const overlapsMonth =
      assignment.effectiveFrom <= monthEnd &&
      (!assignment.effectiveTo || assignment.effectiveTo >= monthStart);
    if (assignment.brandProcessId !== input.scope.id || !overlapsMonth) continue;
    if (!assignment.employee.isActive && !diagnosedIneligible.has(assignment.employeeId)) {
      conflicts.push(
        createConflict(
          input,
          "EMPLOYEE_INACTIVE",
          "WARNING",
          null,
          "An assigned employee is inactive and will be excluded from generation.",
          "Reactivate the employee or assign an active employee if this person is needed for coverage.",
          assignment.employee,
        ),
      );
      diagnosedIneligible.add(assignment.employeeId);
    } else if (
      assignment.status !== AssignmentStatus.ACTIVE &&
      !diagnosedIneligible.has(assignment.employeeId)
    ) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_ASSIGNMENT",
          "INFO",
          null,
          `The employee’s ${assignment.status.toLowerCase()} assignment is not eligible for generation.`,
          "Activate the assignment if the employee should be considered for this period.",
          assignment.employee,
        ),
      );
      diagnosedIneligible.add(assignment.employeeId);
    }
  }
    const candidateCount = new Set(
    input.assignments
      .filter((assignment) => {
        if (assignment.brandProcessId !== input.scope.id || assignment.status !== AssignmentStatus.ACTIVE) return false;
        return assignment.effectiveFrom <= monthEnd && (!assignment.effectiveTo || assignment.effectiveTo >= monthStart);
      })
      .filter((assignment) => assignment.employee.isActive)
      .filter((assignment) =>
        (!assignment.employee.joiningDate || assignment.employee.joiningDate <= monthEnd) &&
        (!assignment.employee.exitDate || assignment.employee.exitDate >= monthStart),
      )
      .map((assignment) => assignment.employeeId),
  ).size;

  if (candidateCount < input.scope.minHeadcount) {
    conflicts.push(
      createConflict(
        input,
        "INSUFFICIENT_ASSIGNED_HEADCOUNT",
        "CRITICAL",
        null,
        `This Brand–Process requires ${input.scope.minHeadcount} assigned employees, but only ${candidateCount} active employees have assignments.`,
        "Add active, effective Employee Assignments for this Brand–Process.",
      ),
    );
  }
  if (input.scope.maxHeadcount !== null && candidateCount > input.scope.maxHeadcount) {
    conflicts.push(
      createConflict(
        input,
        "EXCESS_ASSIGNED_HEADCOUNT",
        "WARNING",
        null,
        `${candidateCount} active employees are assigned, above the configured maximum of ${input.scope.maxHeadcount}.`,
        "Review active assignments and the Brand–Process headcount limit.",
      ),
    );
  }

  const entries: RosterEntryDraft[] = [];
  const monthShiftHours = new Map<string, number>();
  const monthDays = new Map<string, number>();
  const monthUndesirableShifts = new Map<string, number>();
  const countedEmployeeDates = new Set<string>();
  for (const existing of input.existingEntries) {
    if (existing.entryStatus !== RosterEntryStatus.SCHEDULED) continue;
    if (existing.shiftDate < monthStart || existing.shiftDate > monthEnd) continue;
    monthShiftHours.set(
      existing.employeeId,
      (monthShiftHours.get(existing.employeeId) ?? 0) + hoursForEntry(input, existing),
    );
    const dayKey = `${existing.employeeId}:${rosterDateString(existing.shiftDate)}`;
    if (!countedEmployeeDates.has(dayKey)) {
      countedEmployeeDates.add(dayKey);
      monthDays.set(existing.employeeId, (monthDays.get(existing.employeeId) ?? 0) + 1);
    }
    if (isWeekendDate(existing.shiftDate)) {
      monthUndesirableShifts.set(
        existing.employeeId,
        (monthUndesirableShifts.get(existing.employeeId) ?? 0) + 1,
      );
    }
  }

  for (const context of contexts) {
    const candidates = getCandidates(input, context.date);
    candidates.forEach((candidate) => activeEmployees.set(candidate.employee.id, candidate.employee));

    if (context.isHoliday && context.closedStatus === "HOLIDAY") {
      for (const candidate of candidates) {
        entries.push(markerEntry(input, candidate, context, RosterEntryStatus.HOLIDAY));
      }
      continue;
    }

    if (!context.operating || !context.shiftStart || !context.shiftEnd) continue;

    const blockedCandidates = new Set<string>();
    const blockedReasons = new Map<string, string>();
    for (const candidate of candidates) {
      const leave = leaveForShift(input, candidate.employee.id, context.shiftStart, context.shiftEnd);
      const weeklyOff = weeklyOffForShift(input, candidate.employee.id, context.shiftStart, context.shiftEnd);
      if (leave) {
        const isValidCompOff = leave.leaveType !== LeaveType.COMP_OFF || isCompOffLeaveValid(leave);
        if (!isValidCompOff) {
          conflicts.push(
            createConflict(
              input,
              "COMPOFF_USAGE_INVALID",
              "CRITICAL",
              context.dateString,
              "Comp-Off marker does not have a currently approved leave request and matching available credit usage.",
              "Resolve the linked leave and Comp-Off status, then regenerate the draft.",
              candidate.employee,
            ),
          );
        }
        const marker = markerEntry(
          input,
          candidate,
          context,
          leave.leaveType === LeaveType.COMP_OFF ? RosterEntryStatus.COMP_OFF : RosterEntryStatus.LEAVE,
        );
        if (leave.isHalfDay && leave.leaveType !== LeaveType.COMP_OFF) {
          marker.notes = "Half-day leave; full shift withheld because the leave period is not specified.";
        }
        entries.push(marker);
        blockedCandidates.add(candidate.employee.id);
        blockedReasons.set(candidate.employee.id, leave.leaveType === LeaveType.COMP_OFF && !isValidCompOff
          ? "approved Comp-Off does not match a valid USED credit"
          : leave.isHalfDay
            ? "half-day leave has no AM/PM interval configured, so the full shift is withheld"
            : "approved leave overlaps the shift");
      } else if (weeklyOff) {
        const marker = markerEntry(input, candidate, context, RosterEntryStatus.WEEKLY_OFF);
        if (partialWeeklyOffForShift(input, weeklyOff, context.shiftStart, context.shiftEnd)) {
          marker.notes = "Half-day weekly off; full shift withheld because the off period is not specified.";
        }
        entries.push(marker);
        blockedCandidates.add(candidate.employee.id);
        blockedReasons.set(candidate.employee.id, partialWeeklyOffForShift(input, weeklyOff, context.shiftStart, context.shiftEnd)
          ? "weekly-off pattern has no AM/PM interval configured, so the full shift is withheld"
          : `weekly-off pattern ${weeklyOff.patternName ?? weeklyOff.id} applies`);
      }
    }

    const undesirableToday = isUndesirableContext(context);
    const chosenToday = new Set<string>();
    for (let slot = 0; slot < context.requiredStaff; slot += 1) {
      const ordered = [...candidates].sort((a, b) => {
        const aCapacity = Math.max(1, a.employee.weeklyCapacityHours * a.allocationPercentage / 100);
        const bCapacity = Math.max(1, b.employee.weeklyCapacityHours * b.allocationPercentage / 100);
        if (undesirableToday) {
          const aUndesirable = (monthUndesirableShifts.get(a.employee.id) ?? 0) / aCapacity;
          const bUndesirable = (monthUndesirableShifts.get(b.employee.id) ?? 0) / bCapacity;
          if (Math.abs(aUndesirable - bUndesirable) > 0.0001) {
            return aUndesirable - bUndesirable;
          }
        }
        const aLoad = (monthShiftHours.get(a.employee.id) ?? 0) / aCapacity;
        const bLoad = (monthShiftHours.get(b.employee.id) ?? 0) / bCapacity;
        return (
          aLoad - bLoad ||
          (monthDays.get(a.employee.id) ?? 0) - (monthDays.get(b.employee.id) ?? 0) ||
          assignmentRolePriority(a.assignment.role) - assignmentRolePriority(b.assignment.role) ||
          a.employee.id.localeCompare(b.employee.id)
        );
      });

      let assigned: Candidate | undefined;
      const failureReasons = new Set<string>();
      for (const candidate of ordered) {
        if (blockedCandidates.has(candidate.employee.id) || chosenToday.has(candidate.employee.id)) continue;
        const failure = candidateFailure(input, candidate, context, entries);
        if (failure) {
          failureReasons.add(failure);
          continue;
        }
        assigned = candidate;
        break;
      }

      if (assigned) {
        entries.push(markerEntry(input, assigned, context, RosterEntryStatus.SCHEDULED));
        const duration = context.scheduledHours ?? context.rule!.dailyWorkingHours;
        monthShiftHours.set(assigned.employee.id, (monthShiftHours.get(assigned.employee.id) ?? 0) + duration);
        if (undesirableToday) {
          monthUndesirableShifts.set(
            assigned.employee.id,
            (monthUndesirableShifts.get(assigned.employee.id) ?? 0) + 1,
          );
        }
        const employeeDateKey = `${assigned.employee.id}:${context.dateString}`;
        if (!countedEmployeeDates.has(employeeDateKey)) {
          countedEmployeeDates.add(employeeDateKey);
          monthDays.set(assigned.employee.id, (monthDays.get(assigned.employee.id) ?? 0) + 1);
        }
        chosenToday.add(assigned.employee.id);
      } else {
        for (const candidate of candidates) {
          if (chosenToday.has(candidate.employee.id)) continue;
          const reason = blockedReasons.get(candidate.employee.id) ??
            candidateFailure(input, candidate, context, entries);
          if (!reason) continue;
          failureReasons.add(reason);
          const type = failureConflictType(input, candidate, context, reason);
          conflicts.push(
            createConflict(
              input,
              type,
              "CRITICAL",
              context.dateString,
              `${candidate.employee.name} could not be scheduled on ${context.dateString}: ${reason}.`,
              "Resolve the employee’s eligibility or capacity constraint, or assign another eligible employee.",
              candidate.employee,
            ),
          );
        }
        const reasonText = [...failureReasons].slice(0, 3).join("; ");
        conflicts.push(
          createConflict(
            input,
            "STAFFING_SHORTAGE",
            "CRITICAL",
            context.dateString,
            `Staffing requirement is ${context.requiredStaff}; generated ${chosenToday.size}.${reasonText ? ` Eligibility limits: ${reasonText}` : " No eligible employee remains for this shift."}`,
            "Review assignments, approved leave, weekly offs, capacity, and shift constraints; adjust configuration only when operationally correct.",
          ),
        );
        break;
      }
    }
  }

  const analysis = makeAnalysis(input, contexts, entries, conflicts);
  const employeeList = [...activeEmployees.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ id, employeeCode, name, podId, podName }) => ({
      id,
      employeeCode,
      name,
      podId,
      podName,
    }));

  return { entries, analysis, employees: employeeList };
}

export interface OrganizationScopeRosterResult {
  scope: RosterScope;
  entries: RosterEntryDraft[];
  analysis: RosterAnalysis;
}

export interface OrganizationRosterGenerationResult {
  scopes: OrganizationScopeRosterResult[];
  analysis: RosterAnalysis;
}

function uniqueExistingEntries(inputs: RosterEngineInput[]): RosterExistingEntry[] {
  const byId = new Map<string, RosterExistingEntry>();
  for (const input of inputs) {
    for (const entry of input.existingEntries) {
      if (entry.rosterStatus === "ARCHIVED") continue;
      if (!byId.has(entry.id)) byId.set(entry.id, entry);
    }
  }
  return [...byId.values()];
}

function asExistingEntry(
  scopeInput: RosterEngineInput,
  entry: RosterEntryDraft,
): RosterExistingEntry {
  const rules = scopeInput.rules.filter(
    (rule) => rule.isActive && activeOnDate(rule.effectiveFrom, rule.effectiveTo, entry.shiftDate),
  );
  const rule = rules.length === 1 ? rules[0] : null;
  const assignment = scopeInput.assignments.find(
    (item) => item.id === entry.assignmentId && item.employeeId === entry.employeeId,
  );
  return {
    id: `org-generation:${scopeInput.scope.id}:${entry.employeeId}:${rosterDateString(entry.shiftDate)}`,
    rosterId: `org-generation:${scopeInput.scope.id}`,
    employeeId: entry.employeeId,
    brandProcessId: entry.brandProcessId,
    shiftDate: entry.shiftDate,
    shiftStart: entry.shiftStart,
    shiftEnd: entry.shiftEnd,
    entryStatus: entry.entryStatus,
    rosterStatus: "DRAFT",
    allocationPercentage: assignment?.allocationPercentage ?? null,
    workingHours: rule ? dailyWorkingHoursForDate(rule, entry.shiftDate) : null,
    minRestHoursBetweenShift: rule?.minRestHoursBetweenShift ?? null,
  };
}

function combineOrganizationAnalysis(
  inputs: RosterEngineInput[],
  scopes: OrganizationScopeRosterResult[],
): RosterAnalysis {
  const conflictsByKey = new Map<string, RosterConflict>();
  for (const result of scopes) {
    for (const conflict of result.analysis.conflicts) {
      conflictsByKey.set(`${result.scope.id}:${conflict.key}`, {
        ...conflict,
        key: `${result.scope.id}:${conflict.key}`,
      });
    }
  }
  const severityRank = { CRITICAL: 0, WARNING: 1, INFO: 2 };
  const conflicts = [...conflictsByKey.values()].sort((a, b) =>
    severityRank[a.severity] - severityRank[b.severity] ||
    (a.date ?? "").localeCompare(b.date ?? "") ||
    a.brandName.localeCompare(b.brandName) ||
    a.processName.localeCompare(b.processName) ||
    a.type.localeCompare(b.type),
  );
  const days = scopes.flatMap((result) => result.analysis.days).sort((a, b) =>
    a.date.localeCompare(b.date) ||
    a.brandName.localeCompare(b.brandName) ||
    a.processName.localeCompare(b.processName),
  );
  const requiredSlots = scopes.reduce((sum, result) => sum + result.analysis.requiredSlots, 0);
  const coveredSlots = scopes.reduce((sum, result) => sum + result.analysis.coveredSlots, 0);
  const monthStart = dayDate(inputs[0]!.year, inputs[0]!.month, 1);
  const monthEnd = dayDate(inputs[0]!.year, inputs[0]!.month, new Date(Date.UTC(inputs[0]!.year, inputs[0]!.month, 0)).getUTCDate());
  const eligibleEmployees = new Set<string>();
  for (const input of inputs) {
    for (const assignment of input.assignments) {
      if (
        assignment.brandProcessId === input.scope.id &&
        assignment.status === AssignmentStatus.ACTIVE &&
        assignment.employee.isActive &&
        assignment.effectiveFrom <= monthEnd &&
        (!assignment.effectiveTo || assignment.effectiveTo >= monthStart) &&
        (!assignment.employee.joiningDate || assignment.employee.joiningDate <= monthEnd) &&
        (!assignment.employee.exitDate || assignment.employee.exitDate >= monthStart)
      ) {
        eligibleEmployees.add(assignment.employeeId);
      }
    }
  }
  return {
    conflicts,
    days,
    totalEmployees: eligibleEmployees.size,
    totalScheduledShifts: scopes.reduce((sum, result) => sum + result.analysis.totalScheduledShifts, 0),
    workingDays: scopes.reduce((sum, result) => sum + result.analysis.workingDays, 0),
    coveredDays: scopes.reduce((sum, result) => sum + result.analysis.coveredDays, 0),
    coveragePercentage: requiredSlots === 0 ? null : Math.round((coveredSlots * 100) / requiredSlots),
    requiredSlots,
    coveredSlots,
  };
}

/**
 * Generates every included Brand–Process in date order while passing each
 * newly scheduled shift into later scopes as a shared capacity commitment.
 * Scope order rotates daily so shared employees are not always consumed by
 * the same Brand–Process when calendars and staffing needs coincide.
 */
export function generateOrganizationMonthlyRoster(
  rawInputs: RosterEngineInput[],
): OrganizationRosterGenerationResult {
  if (rawInputs.length === 0) {
    throw new Error("At least one active Brand–Process configuration is required.");
  }
  const { year, month } = rawInputs[0]!;
  const uniqueScopeIds = new Set<string>();
  for (const input of rawInputs) {
    if (input.year !== year || input.month !== month) {
      throw new Error("All organization-wide inputs must use the same month and year.");
    }
    if (uniqueScopeIds.has(input.scope.id)) {
      throw new Error(`Duplicate Brand–Process input: ${input.scope.id}.`);
    }
    uniqueScopeIds.add(input.scope.id);
  }

  const inputs = [...rawInputs].sort((a, b) =>
    a.scope.brandName.localeCompare(b.scope.brandName) ||
    a.scope.processName.localeCompare(b.scope.processName) ||
    a.scope.id.localeCompare(b.scope.id),
  );
  const baseExisting = uniqueExistingEntries(inputs);
  const entriesByScope = new Map(inputs.map((input) => [input.scope.id, [] as RosterEntryDraft[]]));
  const monthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const scheduledAcrossScopes: RosterExistingEntry[] = [];

  for (let day = 1; day <= monthDays; day += 1) {
    const date = rosterDateString(dayDate(year, month, day));
    const offset = (day - 1) % inputs.length;
    const orderedInputs = [...inputs.slice(offset), ...inputs.slice(0, offset)];
    for (const input of orderedInputs) {
      const currentExternal = new Map<string, RosterExistingEntry>();
      for (const entry of [...baseExisting, ...scheduledAcrossScopes]) {
        if (!currentExternal.has(entry.id)) currentExternal.set(entry.id, entry);
      }
      const daily = generateMonthlyRoster(
        { ...input, existingEntries: [...currentExternal.values()] },
        { dateFilter: date },
      );
      entriesByScope.get(input.scope.id)!.push(...daily.entries);
      for (const entry of daily.entries) {
        if (entry.entryStatus === RosterEntryStatus.SCHEDULED) {
          scheduledAcrossScopes.push(asExistingEntry(input, entry));
        }
      }
    }
  }

  const scopes: OrganizationScopeRosterResult[] = inputs.map((input) => {
    const entries = entriesByScope.get(input.scope.id)!;
    const otherGeneratedEntries = scheduledAcrossScopes.filter(
      (entry) => entry.brandProcessId !== input.scope.id,
    );
    const existingEntries = uniqueExistingEntries([
      { ...input, existingEntries: [...baseExisting, ...otherGeneratedEntries] },
    ]);
    const analysis = analyzeRosterEntries({ ...input, existingEntries }, entries);
    return { scope: input.scope, entries, analysis };
  });

  return { scopes, analysis: combineOrganizationAnalysis(inputs, scopes) };
}

export function proposeRosterEntry(
  input: RosterEngineInput,
  employeeId: string,
  dateString: string,
  currentEntries: RosterEntryDraft[],
): { entry: RosterEntryDraft | null; reason: string | null } {
  const { contexts } = buildDayContexts(input);
  const context = contexts.find((day) => day.dateString === dateString);
  if (!context || !context.operating || !context.rule || !context.shiftStart || !context.shiftEnd) {
    return { entry: null, reason: "The selected date is not an operating day with a valid Working Rule." };
  }

  if (currentEntries.some(
    (entry) =>
      entry.employeeId === employeeId &&
      rosterDateString(entry.shiftDate) === dateString &&
      entry.entryStatus === RosterEntryStatus.SCHEDULED,
  )) {
    return { entry: null, reason: "This employee already has a scheduled shift on the selected date." };
  }

  const scheduledCount = currentEntries.filter(
    (entry) =>
      rosterDateString(entry.shiftDate) === dateString &&
      entry.entryStatus === RosterEntryStatus.SCHEDULED,
  ).length;
  if (context.rule.maxStaffing !== null && scheduledCount >= context.rule.maxStaffing) {
    return { entry: null, reason: `The Working Rule maximum of ${context.rule.maxStaffing} staff is already reached.` };
  }

  const candidate = getCandidates(input, context.date).find((item) => item.employee.id === employeeId);
  if (!candidate) {
    return { entry: null, reason: "Employee is not active and assigned to this Brand–Process on the selected date." };
  }

  const failure = candidateFailure(input, candidate, context, currentEntries);
  if (failure) return { entry: null, reason: failure };

  return {
    entry: {
      ...markerEntry(input, candidate, context, RosterEntryStatus.SCHEDULED),
      isOverride: true,
      notes: "Manually added during draft review.",
    },
    reason: null,
  };
}

export function proposeRosterEntrySchedule(
  input: RosterEngineInput,
  employeeId: string,
  dateString: string,
  startTime: string,
  endTime: string,
  currentEntries: RosterEntryDraft[],
): { entry: RosterEntryDraft | null; reason: string | null } {
  const { contexts } = buildDayContexts(input);
  const baseContext = contexts.find((day) => day.dateString === dateString);
  if (!baseContext || !baseContext.operating || !baseContext.rule || !baseContext.shiftStart || !baseContext.shiftEnd) {
    return { entry: null, reason: "The selected date is not an operating day with a valid Working Rule." };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) {
    return { entry: null, reason: "Enter valid 24-hour start and end times in HH:mm format." };
  }
  if (currentEntries.some(
    (entry) =>
      entry.employeeId === employeeId &&
      rosterDateString(entry.shiftDate) === dateString &&
      entry.entryStatus === RosterEntryStatus.SCHEDULED,
  )) {
    return { entry: null, reason: "This employee already has a scheduled shift on the selected date." };
  }
  const scheduledCount = currentEntries.filter(
    (entry) =>
      rosterDateString(entry.shiftDate) === dateString &&
      entry.entryStatus === RosterEntryStatus.SCHEDULED,
  ).length;
  if (baseContext.rule.maxStaffing !== null && scheduledCount >= baseContext.rule.maxStaffing) {
    return { entry: null, reason: `The Working Rule maximum of ${baseContext.rule.maxStaffing} staff is already reached.` };
  }

  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  const startMinutes = startHour! * 60 + startMinute!;
  const endMinutes = endHour! * 60 + endMinute!;
  const start = localDateTimeToUtc(dateString, startMinutes, input.scope.timezone);
  const endDate = baseContext.rule.crossesMidnight && endMinutes <= startMinutes
    ? addDays(baseContext.date, 1)
    : baseContext.date;
  const end = localDateTimeToUtc(rosterDateString(endDate), endMinutes, input.scope.timezone);
  if (!start || !end || end <= start || intervalHours(start, end) > 24) {
    return { entry: null, reason: "The selected shift time range is invalid in the Brand–Process timezone." };
  }
  if (
    start < baseContext.shiftStart ||
    end > baseContext.shiftEnd ||
    intervalHours(start, end) + 0.001 < (baseContext.scheduledHours ?? 0)
  ) {
    return {
      entry: null,
      reason: `Choose a shift within ${baseContext.startTime}–${baseContext.endTime} that provides at least ${baseContext.scheduledHours} working hours.`,
    };
  }

  const candidate = getCandidates(input, baseContext.date).find((item) => item.employee.id === employeeId);
  if (!candidate) {
    return { entry: null, reason: "Employee is not active and assigned to this Brand–Process on the selected date." };
  }
  const context: DayContext = { ...baseContext, shiftStart: start, shiftEnd: end };
  const failure = candidateFailure(input, candidate, context, currentEntries);
  if (failure) return { entry: null, reason: failure };
  return {
    entry: {
      ...markerEntry(input, candidate, context, RosterEntryStatus.SCHEDULED),
      isOverride: true,
      notes: "Shift date and time changed during draft review.",
    },
    reason: null,
  };
}

export interface CandidateShiftEvaluation {
  employee: RosterEmployee;
  eligible: boolean;
  assignmentId: string | null;
  assignmentRole: AssignmentRole | null;
  allocationPercentage: number;
  weeklyCapacityHours: number;
  weeklyHoursUsed: number;
  scopeWeeklyHoursUsed: number;
  scopeWeeklyMaxHours: number;
  remainingWeeklyHours: number;
  remainingScopeHours: number;
  shiftHours: number;
  consecutiveWorkDaysIfAssigned: number;
  maxConsecutiveWorkDays: number;
  reasons: string[];
  blockingReasons: string[];
  warnings: string[];
}

export function evaluateCandidateForShift(
  input: RosterEngineInput,
  employeeId: string,
  dateString: string,
  currentEntries: RosterEntryDraft[],
  options?: { shiftStart?: Date; shiftEnd?: Date },
): CandidateShiftEvaluation | null {
  const { contexts } = buildDayContexts(input);
  const baseContext = contexts.find((day) => day.dateString === dateString);
  const assignmentsForEmployee = input.assignments.filter(
    (a) => a.employeeId === employeeId && a.brandProcessId === input.scope.id,
  );
  const employee = assignmentsForEmployee[0]?.employee;
  if (!employee) return null;

  const blockingReasons: string[] = [];
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (!baseContext || !baseContext.operating || !baseContext.rule || !baseContext.shiftStart || !baseContext.shiftEnd) {
    blockingReasons.push("The selected date is not an operating day with an active Working Rule.");
    return {
      employee,
      eligible: false,
      assignmentId: null,
      assignmentRole: null,
      allocationPercentage: 0,
      weeklyCapacityHours: employee.weeklyCapacityHours,
      weeklyHoursUsed: 0,
      scopeWeeklyHoursUsed: 0,
      scopeWeeklyMaxHours: 0,
      remainingWeeklyHours: employee.weeklyCapacityHours,
      remainingScopeHours: 0,
      shiftHours: 0,
      consecutiveWorkDaysIfAssigned: 0,
      maxConsecutiveWorkDays: baseContext?.rule?.maxConsecutiveWorkDays ?? 6,
      reasons,
      blockingReasons,
      warnings,
    };
  }

  const rule = baseContext.rule;
  const shiftStart = options?.shiftStart ?? baseContext.shiftStart;
  const shiftEnd = options?.shiftEnd ?? baseContext.shiftEnd;
  const shiftHours = baseContext.scheduledHours ?? rule.dailyWorkingHours;

  if (!employee.isActive) blockingReasons.push("Employee is inactive.");
  if (employee.joiningDate && baseContext.date < employee.joiningDate) {
    blockingReasons.push("Shift date precedes employee joining date.");
  }
  if (employee.exitDate && baseContext.date > employee.exitDate) {
    blockingReasons.push("Shift date is after employee exit date.");
  }

  const validAssignments = assignmentsForDate(input, employeeId, baseContext.date);
  const sortedAssignments = [...validAssignments].sort(
    (a, b) => assignmentRolePriority(a.role) - assignmentRolePriority(b.role) || a.id.localeCompare(b.id),
  );
  const primaryAssignment = sortedAssignments[0] ?? null;
  const allocationPercentage = Math.min(
    100,
    validAssignments.reduce((sum, item) => sum + item.allocationPercentage, 0),
  );

  if (validAssignments.length === 0) {
    blockingReasons.push("No active Employee Assignment covers this Brand–Process and date.");
  } else {
    if (validAssignments.length > 1) {
      blockingReasons.push("Multiple overlapping active assignments exist for this Brand–Process and date.");
    }
    reasons.push(
      `Assigned as ${primaryAssignment!.role} (${allocationPercentage}% allocation).`,
    );
  }

  if (
    currentEntries.some(
      (entry) =>
        entry.employeeId === employeeId &&
        rosterDateString(entry.shiftDate) === dateString &&
        entry.entryStatus === RosterEntryStatus.SCHEDULED,
    )
  ) {
    blockingReasons.push("Already has a scheduled shift in this Brand–Process on this date.");
  }

  const leave = leaveForShift(input, employeeId, shiftStart, shiftEnd);
  if (leave) {
    if (leave.leaveType === LeaveType.COMP_OFF) {
      blockingReasons.push(
        isCompOffLeaveValid(leave)
          ? "Approved Comp-Off leave overlaps this shift."
          : "Approved Comp-Off leave overlaps this shift (missing valid USED credit).",
      );
    } else {
      blockingReasons.push(`Approved ${leave.leaveType.toLowerCase()} leave overlaps this shift.`);
    }
  } else {
    reasons.push("No approved leave conflict.");
  }

  const weeklyOff = weeklyOffForShift(input, employeeId, shiftStart, shiftEnd);
  if (weeklyOff) {
    blockingReasons.push(
      `Scheduled weekly off applies (${weeklyOff.patternName ?? weeklyOff.patternType}).`,
    );
  } else {
    reasons.push("Available under weekly-off calendar.");
  }

  const entries = shiftEntriesForEmployee(employeeId, currentEntries, input.existingEntries);
  const overlapping = entries.filter((entry) => intervalsOverlap(shiftStart, shiftEnd, entry.shiftStart, entry.shiftEnd));
  if (overlapping.length > 0) {
    blockingReasons.push("Overlaps another scheduled shift in this or another Brand–Process.");
  } else {
    reasons.push("No overlapping shifts across all active rosters.");
  }

  let restViolation = false;
  for (const entry of entries) {
    const restMs = entry.shiftEnd <= shiftStart
      ? shiftStart.getTime() - entry.shiftEnd.getTime()
      : shiftEnd.getTime() <= entry.shiftStart.getTime()
        ? entry.shiftStart.getTime() - shiftEnd.getTime()
        : Number.POSITIVE_INFINITY;
    const requiredRestHours = Math.max(rule.minRestHoursBetweenShift, entry.minRestHoursBetweenShift ?? 0);
    if (restMs < requiredRestHours * HOUR_MS) {
      blockingReasons.push(`Violates minimum ${requiredRestHours}h rest between shifts.`);
      restViolation = true;
      break;
    }
  }
  if (!restViolation && overlapping.length === 0) {
    reasons.push(`Meets minimum ${rule.minRestHoursBetweenShift}h rest requirement.`);
  }

  const targetWeek = weekKey(baseContext.date);
  const weekEntries = entries.filter((entry) => weekKey(entry.shiftDate) === targetWeek);
  const scopeWeeklyHoursUsed = Number(
    weekEntries
      .filter((entry) => entry.brandProcessId === input.scope.id)
      .reduce((sum, entry) => sum + hoursForEntry(input, entry), 0)
      .toFixed(2),
  );
  const weeklyHoursUsed = Number(
    weekEntries.reduce((sum, entry) => sum + hoursForEntry(input, entry), 0).toFixed(2),
  );
  const scopeWeeklyMaxHours = Number(
    ((employee.weeklyCapacityHours * allocationPercentage) / 100).toFixed(2),
  );
  const remainingWeeklyHours = Number(Math.max(0, employee.weeklyCapacityHours - weeklyHoursUsed).toFixed(2));
  const remainingScopeHours = Number(Math.max(0, scopeWeeklyMaxHours - scopeWeeklyHoursUsed).toFixed(2));

  if (validAssignments.length > 0 && scopeWeeklyHoursUsed + shiftHours > scopeWeeklyMaxHours + 0.001) {
    blockingReasons.push(
      `Exceeds ${allocationPercentage}% scope weekly limit (${scopeWeeklyHoursUsed}h used + ${shiftHours}h > ${scopeWeeklyMaxHours}h).`,
    );
  }
  if (weeklyHoursUsed + shiftHours > employee.weeklyCapacityHours + 0.001) {
    blockingReasons.push(
      `Exceeds ${employee.weeklyCapacityHours}h total weekly capacity (${weeklyHoursUsed}h used + ${shiftHours}h).`,
    );
  } else if (validAssignments.length > 0 && scopeWeeklyHoursUsed + shiftHours <= scopeWeeklyMaxHours + 0.001) {
    reasons.push(
      `Capacity available: ${weeklyHoursUsed}/${employee.weeklyCapacityHours}h used this week (${remainingScopeHours}h scope headroom).`,
    );
  }

  const scheduledDays = new Set(entries.map((entry) => rosterDateString(entry.shiftDate)));
  scheduledDays.add(dateString);
  let consecutive = 1;
  for (let offset = 1; offset <= rule.maxConsecutiveWorkDays + 1; offset += 1) {
    if (scheduledDays.has(rosterDateString(addDays(baseContext.date, -offset)))) consecutive += 1;
    else break;
  }
  for (let offset = 1; offset <= rule.maxConsecutiveWorkDays + 1; offset += 1) {
    if (scheduledDays.has(rosterDateString(addDays(baseContext.date, offset)))) consecutive += 1;
    else break;
  }
  if (consecutive > rule.maxConsecutiveWorkDays) {
    blockingReasons.push(
      `Would reach ${consecutive} consecutive workdays (max ${rule.maxConsecutiveWorkDays}).`,
    );
  } else if (consecutive === rule.maxConsecutiveWorkDays) {
    warnings.push(
      `Would reach ${consecutive}/${rule.maxConsecutiveWorkDays} max consecutive workdays.`,
    );
  }

  return {
    employee,
    eligible: blockingReasons.length === 0,
    assignmentId: primaryAssignment?.id ?? null,
    assignmentRole: primaryAssignment?.role ?? null,
    allocationPercentage,
    weeklyCapacityHours: employee.weeklyCapacityHours,
    weeklyHoursUsed,
    scopeWeeklyHoursUsed,
    scopeWeeklyMaxHours,
    remainingWeeklyHours,
    remainingScopeHours,
    shiftHours,
    consecutiveWorkDaysIfAssigned: consecutive,
    maxConsecutiveWorkDays: rule.maxConsecutiveWorkDays,
    reasons,
    blockingReasons,
    warnings,
  };
}

export function analyzeRosterEntries(
  input: RosterEngineInput,
  entries: RosterEntryDraft[],
): RosterAnalysis {
  const { contexts, conflicts } = buildDayContexts(input);
  const scheduled = entries.filter((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED);
  const byDate = new Map<string, RosterEntryDraft[]>();
  const seenEmployeeDate = new Set<string>();

  for (const entry of entries.filter(
    (item) => item.entryStatus !== RosterEntryStatus.SCHEDULED && item.entryStatus !== RosterEntryStatus.CANCELLED,
  )) {
    const date = rosterDateString(entry.shiftDate);
    const context = contexts.find((day) => day.dateString === date);
    const employee = input.assignments.find((assignment) => assignment.employeeId === entry.employeeId)?.employee;
    let current = true;
    let type: RosterConflictType = "INVALID_ASSIGNMENT";
    let message = "Availability marker no longer matches current database records.";
    let correctiveAction = "Regenerate the draft from current rules and availability.";

    if (entry.entryStatus === RosterEntryStatus.COMP_OFF) {
      const leave = leaveForShift(input, entry.employeeId, entry.shiftStart, entry.shiftEnd);
      current = Boolean(leave && isCompOffLeaveValid(leave));
      type = "COMPOFF_USAGE_INVALID";
      message = "Comp-Off marker does not have a currently approved leave request and matching available credit usage.";
      correctiveAction = "Resolve the linked leave and Comp-Off status, then regenerate the draft.";
    } else if (entry.entryStatus === RosterEntryStatus.LEAVE) {
      const leave = leaveForShift(input, entry.employeeId, entry.shiftStart, entry.shiftEnd);
      current = Boolean(leave && leave.leaveType !== LeaveType.COMP_OFF);
      type = "APPROVED_LEAVE_CONFLICT";
      message = "Leave marker no longer matches an approved non-Comp-Off leave request.";
    } else if (entry.entryStatus === RosterEntryStatus.WEEKLY_OFF) {
      current = Boolean(weeklyOffForShift(input, entry.employeeId, entry.shiftStart, entry.shiftEnd));
      type = "WEEKLY_OFF_CONFLICT";
      message = "Weekly-off marker no longer matches an active effective pattern.";
    } else if (entry.entryStatus === RosterEntryStatus.HOLIDAY) {
      current = Boolean(context?.isHoliday && context.closedStatus === "HOLIDAY");
      type = "HOLIDAY_CONFLICT";
      message = "Holiday marker no longer matches a currently applicable closed holiday.";
    }

    if (!current) {
      conflicts.push(createConflict(input, type, "CRITICAL", date, message, correctiveAction, employee));
    }
  }

  for (const entry of scheduled) {
    const date = rosterDateString(entry.shiftDate);
    const context = contexts.find((day) => day.dateString === date);
    if (!context || !context.operating) {
      const holidayClosed = context?.closedStatus === "HOLIDAY";
      conflicts.push(
        createConflict(
          input,
          holidayClosed ? "HOLIDAY_CONFLICT" : "INVALID_WORKING_DAY",
          "CRITICAL",
          date,
          holidayClosed
            ? "Employee is scheduled on a closed holiday."
            : "Employee is scheduled on a day when this Brand–Process is not operating.",
          "Remove or reassign the shift, or correct the operating calendar if it is wrong.",
          input.assignments.find((assignment) => assignment.employeeId === entry.employeeId)?.employee,
        ),
      );
    }

    if (entry.shiftEnd <= entry.shiftStart || intervalHours(entry.shiftStart, entry.shiftEnd) > 24) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_SHIFT_TIMING",
          "CRITICAL",
          date,
          "Shift end must be after its start and the shift cannot exceed 24 hours.",
          "Correct the shift time range.",
          input.assignments.find((assignment) => assignment.employeeId === entry.employeeId)?.employee,
        ),
      );
    }

    const entryHours = intervalHours(entry.shiftStart, entry.shiftEnd);
    if (
      context?.operating &&
      context.shiftStart &&
      context.shiftEnd &&
      (entry.shiftStart < context.shiftStart ||
        entry.shiftEnd > context.shiftEnd ||
        entryHours + 0.001 < (context.scheduledHours ?? 0))
    ) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_SHIFT_TIMING",
          "CRITICAL",
          date,
          `Scheduled shift falls outside the current Working Rule window of ${context.startTime}–${context.endTime}, or is shorter than ${context.scheduledHours} working hours.`,
          "Move the shift within the configured operating window and preserve the required daily working hours.",
          input.assignments.find((assignment) => assignment.employeeId === entry.employeeId)?.employee,
        ),
      );
    }

    const assignment = input.assignments.find(
      (item) =>
        item.id === entry.assignmentId &&
        item.employeeId === entry.employeeId &&
        item.brandProcessId === input.scope.id &&
        item.status === AssignmentStatus.ACTIVE &&
        activeOnDate(item.effectiveFrom, item.effectiveTo, entry.shiftDate),
    );
    if (!assignment) {
      conflicts.push(
        createConflict(
          input,
          "INVALID_ASSIGNMENT",
          "CRITICAL",
          date,
          "Scheduled employee has no matching active Employee Assignment for this date and Brand–Process.",
          "Assign the employee to this Brand–Process for the shift date or remove the shift.",
          input.assignments.find((item) => item.employeeId === entry.employeeId)?.employee,
        ),
      );
    } else if (!assignment.employee.isActive) {
      conflicts.push(
        createConflict(
          input,
          "EMPLOYEE_INACTIVE",
          "CRITICAL",
          date,
          "An inactive employee is scheduled.",
          "Remove the shift or reactivate the employee through the workforce workflow.",
          assignment.employee,
        ),
      );
    }

    const candidate = assignment
      ? getCandidates(input, entry.shiftDate).find((item) => item.employee.id === entry.employeeId)
      : undefined;
    if (candidate) {
      const leave = leaveForShift(input, entry.employeeId, entry.shiftStart, entry.shiftEnd);
      if (leave) {
        const validCompOff = isCompOffLeaveValid(leave);
        conflicts.push(
          createConflict(
            input,
            leave.leaveType === LeaveType.COMP_OFF && !validCompOff
              ? "COMPOFF_USAGE_INVALID"
              : "APPROVED_LEAVE_CONFLICT",
            "CRITICAL",
            date,
            leave.leaveType === LeaveType.COMP_OFF
              ? validCompOff
                ? "Employee is scheduled during approved Comp-Off leave."
                : "Employee is scheduled during approved Comp-Off leave or its credit is not marked USED."
              : "Employee is scheduled during approved leave.",
            "Remove the shift or resolve the approved leave before publishing.",
            candidate.employee,
          ),
        );
      }
      const weeklyOff = weeklyOffForShift(input, entry.employeeId, entry.shiftStart, entry.shiftEnd);
      if (weeklyOff) {
        conflicts.push(
          createConflict(
            input,
            "WEEKLY_OFF_CONFLICT",
            "CRITICAL",
            date,
            "Employee is scheduled during a weekly off.",
            "Remove the shift or correct the effective weekly-off pattern.",
            candidate.employee,
          ),
        );
      }
      if (candidate.employee.joiningDate && entry.shiftDate < candidate.employee.joiningDate) {
        conflicts.push(
          createConflict(input, "INVALID_ASSIGNMENT", "CRITICAL", date, "Shift is before the employee’s joining date.", "Move the shift to an eligible employment date.", candidate.employee),
        );
      }
      if (candidate.employee.exitDate && entry.shiftDate > candidate.employee.exitDate) {
        conflicts.push(
          createConflict(input, "INVALID_ASSIGNMENT", "CRITICAL", date, "Shift is after the employee’s exit date.", "Move the shift to an eligible employment date.", candidate.employee),
        );
      }
    }

    const duplicateKey = `${entry.employeeId}:${date}`;
    if (seenEmployeeDate.has(duplicateKey)) {
      conflicts.push(
        createConflict(
          input,
          "DUPLICATE_EMPLOYEE_ASSIGNMENT",
          "CRITICAL",
          date,
          "Employee has more than one scheduled assignment in this Brand–Process on the same date.",
          "Keep one assignment for the employee on this date.",
          candidate?.employee,
        ),
      );
    }
    seenEmployeeDate.add(duplicateKey);

    const entriesForDate = byDate.get(date) ?? [];
    entriesForDate.push(entry);
    byDate.set(date, entriesForDate);
  }

  const allScheduled = [
    ...scheduled.map((entry) => ({
      employeeId: entry.employeeId,
      date: entry.shiftDate,
      start: entry.shiftStart,
      end: entry.shiftEnd,
      scopeId: input.scope.id,
      hours: hoursForEntry(input, {
        brandProcessId: input.scope.id,
        shiftDate: entry.shiftDate,
        shiftStart: entry.shiftStart,
        shiftEnd: entry.shiftEnd,
      }),
      minRestHoursBetweenShift: contexts.find((context) => context.dateString === rosterDateString(entry.shiftDate))?.rule?.minRestHoursBetweenShift ?? 0,
      rosterStatus: "DRAFT" as string,
      source: "current" as const,
    })),
    ...input.existingEntries
      .filter((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED)
      .map((entry) => ({
        employeeId: entry.employeeId,
        date: entry.shiftDate,
        start: entry.shiftStart,
        end: entry.shiftEnd,
        scopeId: entry.brandProcessId,
        hours: entry.workingHours ?? intervalHours(entry.shiftStart, entry.shiftEnd),
        minRestHoursBetweenShift: entry.minRestHoursBetweenShift ?? 0,
        rosterStatus: entry.rosterStatus,
        source: "existing" as const,
      })),
  ];

  for (let left = 0; left < allScheduled.length; left += 1) {
    const a = allScheduled[left]!;
    for (let right = left + 1; right < allScheduled.length; right += 1) {
      const b = allScheduled[right]!;
      if (a.employeeId !== b.employeeId || (a.source === "existing" && b.source === "existing")) continue;
      const candidate = input.assignments.find((assignment) => assignment.employeeId === a.employeeId)?.employee;
      const date = b.source === "current" && a.source === "existing"
        ? rosterDateString(b.date)
        : rosterDateString(a.date);
      if (intervalsOverlap(a.start, a.end, b.start, b.end)) {
        const isPublishedConflict =
          a.scopeId !== b.scopeId &&
          (a.rosterStatus === "PUBLISHED" || b.rosterStatus === "PUBLISHED");
        conflicts.push(
          createConflict(
            input,
            isPublishedConflict ? "PUBLISHED_ROSTER_CONFLICT" : "EMPLOYEE_OVERLAPPING_SHIFT",
            "CRITICAL",
            date,
            isPublishedConflict
              ? "Employee’s shift overlaps an assignment in a published roster."
              : a.scopeId !== b.scopeId
                ? "Employee’s shift overlaps an assignment in another non-archived draft roster."
                : "Employee has overlapping scheduled shifts.",
            "Move or remove one of the overlapping shifts.",
            candidate,
          ),
        );
      }

      const restHours = Math.max(a.minRestHoursBetweenShift, b.minRestHoursBetweenShift);
      const gapMs = a.end <= b.start
        ? b.start.getTime() - a.end.getTime()
        : b.end <= a.start
          ? a.start.getTime() - b.end.getTime()
          : Number.POSITIVE_INFINITY;
      if (gapMs < restHours * HOUR_MS) {
        conflicts.push(
          createConflict(
            input,
            "MINIMUM_REST_VIOLATION",
            "CRITICAL",
            date,
            `Employee has less than the required ${restHours} hours of rest between shifts.`,
            "Adjust the shift dates or times to restore the configured rest period.",
            candidate,
          ),
        );
      }
    }
  }

  for (const context of contexts) {
    if (!context.operating) continue;
    const dayEntries = byDate.get(context.dateString) ?? [];
    if (dayEntries.length < context.requiredStaff) {
      conflicts.push(
        createConflict(
          input,
          "STAFFING_SHORTAGE",
          "CRITICAL",
          context.dateString,
          `Required staffing is ${context.requiredStaff}; only ${dayEntries.length} scheduled shift(s) are present.`,
          "Assign additional eligible employees or review the configured staffing requirement.",
        ),
      );
    }
    if (context.rule?.maxStaffing !== null && context.rule && dayEntries.length > context.rule.maxStaffing) {
      conflicts.push(
        createConflict(
          input,
          "MAX_STAFFING_EXCEEDED",
          "CRITICAL",
          context.dateString,
          `Scheduled staffing ${dayEntries.length} exceeds the configured maximum of ${context.rule.maxStaffing}.`,
          "Remove excess shifts or update the Working Rule if that limit is no longer correct.",
        ),
      );
    }
  }

  for (const entry of scheduled) {
    const context = contexts.find((item) => item.dateString === rosterDateString(entry.shiftDate));
    if (!context?.rule) continue;
    const candidate = getCandidates(input, entry.shiftDate).find((item) => item.employee.id === entry.employeeId);
    if (!candidate) continue;
    const employeeEntries = allScheduled.filter((item) => item.employeeId === entry.employeeId);
    const weekEntries = employeeEntries.filter((item) => weekKey(item.date) === weekKey(entry.shiftDate));
    const targetHours = weekEntries
      .filter((item) => item.scopeId === input.scope.id)
      .reduce((sum, item) => sum + item.hours, 0);
    const totalHours = weekEntries.reduce((sum, item) => sum + item.hours, 0);
    const allocation = Math.min(100, candidate.assignments.reduce((sum, item) => sum + item.allocationPercentage, 0));
    if (targetHours > candidate.employee.weeklyCapacityHours * allocation / 100 + 0.001) {
      conflicts.push(
        createConflict(input, "EMPLOYEE_ALLOCATION_LIMIT", "CRITICAL", rosterDateString(entry.shiftDate), "Employee’s scheduled hours exceed their allocation for this Brand–Process.", "Reduce this employee’s assignments or adjust effective allocation records.", candidate.employee),
      );
    }
    if (totalHours > candidate.employee.weeklyCapacityHours + 0.001) {
      conflicts.push(
        createConflict(input, "EMPLOYEE_CAPACITY_LIMIT", "CRITICAL", rosterDateString(entry.shiftDate), `Employee’s scheduled hours exceed their ${candidate.employee.weeklyCapacityHours}-hour weekly capacity.`, "Redistribute shifts or correct weekly capacity and allocation settings.", candidate.employee),
      );
    }

    const dates = new Set(employeeEntries.map((item) => rosterDateString(item.date)));
    const streakRadius = Math.max(15, context.rule.maxConsecutiveWorkDays);
    let consecutive = 0;
    for (let offset = -streakRadius; offset <= streakRadius; offset += 1) {
      const testDate = addDays(entry.shiftDate, offset);
      if (dates.has(rosterDateString(testDate))) {
        consecutive += 1;
        if (consecutive > context.rule.maxConsecutiveWorkDays) {
          conflicts.push(
            createConflict(input, "MAX_CONSECUTIVE_DAYS", "CRITICAL", rosterDateString(testDate), `Employee exceeds the ${context.rule.maxConsecutiveWorkDays}-day consecutive-work limit.`, "Move a shift or add a rest day.", candidate.employee),
          );
          break;
        }
      } else {
        consecutive = 0;
      }
    }
  }

  return makeAnalysis(input, contexts, entries, uniqueConflicts(conflicts));
}

export function isRosterPublishable(analysis: RosterAnalysis): boolean {
  return !analysis.conflicts.some((conflict) => conflict.severity === "CRITICAL");
}

export function assignmentRolePriority(role: AssignmentRole): number {
  if (role === AssignmentRole.PRIMARY) return 0;
  if (role === AssignmentRole.SECONDARY) return 1;
  return 2;
}

