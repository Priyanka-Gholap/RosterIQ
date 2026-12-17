import {
  CompOffStatus,
  DayOfWeek,
  HolidayScope,
  LeaveType,
  RequestStatus,
  WeeklyOffPatternType,
} from "@/generated/prisma/browser";
import { ServiceError, type FieldErrors } from "@/lib/errors";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const ORDERED_DAYS: DayOfWeek[] = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];

function asObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ServiceError("Invalid JSON request payload.", {
      statusCode: 400,
      code: "INVALID_PAYLOAD",
    });
  }
  return raw as Record<string, unknown>;
}

function throwIfErrors(errors: FieldErrors) {
  if (Object.keys(errors).length > 0) {
    const first = Object.values(errors)[0] ?? "Validation failed.";
    throw new ServiceError(first, {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: errors,
    });
  }
}

function readRequiredString(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  errors: FieldErrors,
  maxLen = 150,
): string {
  const val = typeof obj[key] === "string" ? obj[key].trim() : "";
  if (!val) {
    errors[key] = `${label} is required.`;
  } else if (val.length > maxLen) {
    errors[key] = `${label} must be ${maxLen} characters or fewer.`;
  }
  return val;
}

function readOptionalString(
  obj: Record<string, unknown>,
  key: string,
  maxLen = 1000,
  errors?: FieldErrors,
  label?: string,
): string | null {
  if (obj[key] === undefined || obj[key] === null) return null;
  if (typeof obj[key] !== "string") {
    if (errors && label) errors[key] = `${label} must be text.`;
    return null;
  }
  const trimmed = obj[key].trim();
  if (!trimmed) return null;
  if (errors && label && trimmed.length > maxLen) {
    errors[key] = `${label} must be ${maxLen} characters or fewer.`;
  }
  return trimmed;
}

function readBoolean(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  defaultValue: boolean,
  errors: FieldErrors,
): boolean {
  if (obj[key] === undefined || obj[key] === null) return defaultValue;
  if (typeof obj[key] !== "boolean") {
    errors[key] = `${label} must be true or false.`;
    return defaultValue;
  }
  return obj[key];
}

export function parseIsoDateStrict(
  raw: unknown,
  key: string,
  label: string,
  errors: FieldErrors,
  required: boolean,
): Date | null {
  if (raw === undefined || raw === null || raw === "") {
    if (required) errors[key] = `${label} is required.`;
    return null;
  }
  if (typeof raw !== "string" || !ISO_DATE_REGEX.test(raw.trim())) {
    errors[key] = `${label} must be in YYYY-MM-DD format.`;
    return null;
  }
  const trimmed = raw.trim();
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    errors[key] = `${label} is not a valid calendar date.`;
    return null;
  }
  return parsed;
}

export function parseTimeToDate(
  raw: unknown,
  key: string,
  label: string,
  errors: FieldErrors,
  required: boolean,
): { date: Date | null; minutes: number | null; hhmm: string | null } {
  if (raw === undefined || raw === null || raw === "") {
    if (required) errors[key] = `${label} is required.`;
    return { date: null, minutes: null, hhmm: null };
  }
  if (typeof raw !== "string" || !TIME_HHMM_REGEX.test(raw.trim())) {
    errors[key] = `${label} must be in HH:mm (24-hour) format.`;
    return { date: null, minutes: null, hhmm: null };
  }
  const hhmm = raw.trim();
  const [hhStr, mmStr] = hhmm.split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  return {
    date: new Date(`1970-01-01T${hhmm}:00.000Z`),
    minutes: hh * 60 + mm,
    hhmm,
  };
}

export function formatTimeHHMM(date: Date | null | undefined): string | null {
  if (!date) return null;
  return date.toISOString().slice(11, 16);
}

export function datesOverlap(
  aStart: Date,
  aEnd: Date | null,
  bStart: Date,
  bEnd: Date | null,
): boolean {
  const aFinish = aEnd ? aEnd.getTime() : Number.POSITIVE_INFINITY;
  const bFinish = bEnd ? bEnd.getTime() : Number.POSITIVE_INFINITY;
  return aStart.getTime() <= bFinish && bStart.getTime() <= aFinish;
}

export function findOverlappingRange<T extends { startDate: Date; endDate: Date }>(
  startDate: Date,
  endDate: Date,
  ranges: T[],
): T | undefined {
  return ranges.find((range) => datesOverlap(startDate, endDate, range.startDate, range.endDate));
}

export function computeInclusiveCalendarDays(start: Date, end: Date): number {
  const msPerDay = 86_400_000;
  const diff = Math.round((end.getTime() - start.getTime()) / msPerDay);
  return diff + 1;
}

// =============================================================================
// 1. WORKING RULE VALIDATOR
// =============================================================================

export interface WorkingRuleOperatingDayInput {
  dayOfWeek: DayOfWeek;
  isOperating: boolean;
  minStaffingOverride: number | null;
  workStartTimeOverride: Date | null;
  workEndTimeOverride: Date | null;
}

export interface WorkingRulePayload {
  brandProcessId: string;
  name: string | null;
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
  notes: string | null;
  operatingDays: WorkingRuleOperatingDayInput[];
}

export function validateWorkingRulePayload(raw: unknown): WorkingRulePayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const brandProcessId = readRequiredString(
    obj,
    "brandProcessId",
    "Brand & Process",
    errors,
    64,
  );
  const name = readOptionalString(obj, "name", 120, errors, "Rule name");
  const isActive = readBoolean(obj, "isActive", "Active status", true, errors);

  const effectiveFrom = parseIsoDateStrict(
    obj.effectiveFrom,
    "effectiveFrom",
    "Effective from",
    errors,
    true,
  );
  const effectiveTo = parseIsoDateStrict(
    obj.effectiveTo,
    "effectiveTo",
    "Effective to",
    errors,
    false,
  );
  if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
    errors.effectiveTo = "Effective to date cannot be earlier than effective from date.";
  }

  const startTime = parseTimeToDate(
    obj.workStartTime,
    "workStartTime",
    "Work start time",
    errors,
    true,
  );
  const endTime = parseTimeToDate(
    obj.workEndTime,
    "workEndTime",
    "Work end time",
    errors,
    true,
  );
  const crossesMidnight = readBoolean(
    obj,
    "crossesMidnight",
    "Overnight shift",
    false,
    errors,
  );

  if (startTime.minutes !== null && endTime.minutes !== null) {
    if (!crossesMidnight && endTime.minutes <= startTime.minutes) {
      errors.workEndTime =
        "Work end time must be after start time unless overnight shift is enabled.";
    }
    if (crossesMidnight && endTime.minutes === startTime.minutes) {
      errors.workEndTime = "Overnight shift end time cannot equal start time.";
    }
  }

  const dailyWorkingHours = Number(obj.dailyWorkingHours);
  if (
    !Number.isFinite(dailyWorkingHours) ||
    dailyWorkingHours < 0.5 ||
    dailyWorkingHours > 24
  ) {
    errors.dailyWorkingHours = "Daily working hours must be between 0.5 and 24.";
  } else if (
    startTime.minutes !== null &&
    endTime.minutes !== null &&
    !errors.workEndTime
  ) {
    const windowMinutes = crossesMidnight
      ? endTime.minutes + 24 * 60 - startTime.minutes
      : endTime.minutes - startTime.minutes;
    if (dailyWorkingHours * 60 > windowMinutes + 0.01) {
      errors.dailyWorkingHours = `Daily working hours (${dailyWorkingHours}h) cannot exceed the ${(windowMinutes / 60).toFixed(2).replace(/\.00$/, "")}h shift window.`;
    }
  }

  const minStaffing = Number(obj.minStaffing);
  if (!Number.isInteger(minStaffing) || minStaffing < 1 || minStaffing > 500) {
    errors.minStaffing = "Minimum staffing must be a whole number of at least 1.";
  }

  let maxStaffing: number | null = null;
  if (
    obj.maxStaffing !== undefined &&
    obj.maxStaffing !== null &&
    obj.maxStaffing !== ""
  ) {
    const parsedMax = Number(obj.maxStaffing);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 500) {
      errors.maxStaffing = "Maximum staffing must be a whole number of at least 1.";
    } else if (Number.isInteger(minStaffing) && parsedMax < minStaffing) {
      errors.maxStaffing = "Maximum staffing cannot be less than minimum staffing.";
    } else {
      maxStaffing = parsedMax;
    }
  }

  const operatesOnSundays = readBoolean(
    obj,
    "operatesOnSundays",
    "Sunday operation",
    false,
    errors,
  );
  const operatesOnPublicHolidays = readBoolean(
    obj,
    "operatesOnPublicHolidays",
    "Public holiday operation",
    false,
    errors,
  );

  const maxConsecutiveWorkDays = Number(obj.maxConsecutiveWorkDays ?? 6);
  if (
    !Number.isInteger(maxConsecutiveWorkDays) ||
    maxConsecutiveWorkDays < 1 ||
    maxConsecutiveWorkDays > 31
  ) {
    errors.maxConsecutiveWorkDays =
      "Max consecutive working days must be an integer between 1 and 31.";
  }

  const minRestHoursBetweenShift = Number(obj.minRestHoursBetweenShift ?? 11);
  if (
    !Number.isInteger(minRestHoursBetweenShift) ||
    minRestHoursBetweenShift < 0 ||
    minRestHoursBetweenShift > 48
  ) {
    errors.minRestHoursBetweenShift =
      "Minimum rest hours between shifts must be an integer between 0 and 48.";
  }

  const notes = readOptionalString(obj, "notes", 1000, errors, "Notes");

  const operatingDays: WorkingRuleOperatingDayInput[] = [];
  if (!Array.isArray(obj.operatingDays)) {
    errors.operatingDays = "Operating days configuration for all 7 weekdays is required.";
  } else {
    const seen = new Set<DayOfWeek>();
    for (const rawDay of obj.operatingDays) {
      if (!rawDay || typeof rawDay !== "object") {
        errors.operatingDays = "Invalid weekday configuration entry.";
        break;
      }
      const d = rawDay as Record<string, unknown>;
      const dayOfWeek = d.dayOfWeek as DayOfWeek;
      if (!ORDERED_DAYS.includes(dayOfWeek) || seen.has(dayOfWeek)) {
        errors.operatingDays = "Operating days must contain each weekday exactly once.";
        break;
      }
      seen.add(dayOfWeek);

      const isOperating = readBoolean(
        d,
        "isOperating",
        `${dayOfWeek} operating status`,
        false,
        errors,
      );
      if (dayOfWeek === DayOfWeek.SUNDAY && isOperating && !operatesOnSundays) {
        errors.operatesOnSundays =
          "Sunday cannot be marked as an operating day when 'Operates on Sundays' is disabled.";
      }

      let minStaffingOverride: number | null = null;
      if (
        d.minStaffingOverride !== undefined &&
        d.minStaffingOverride !== null &&
        d.minStaffingOverride !== ""
      ) {
        const parsedOverride = Number(d.minStaffingOverride);
        if (!Number.isInteger(parsedOverride) || parsedOverride < 1 || parsedOverride > 500) {
          errors.operatingDays = `Invalid min staffing override for ${dayOfWeek}.`;
          break;
        }
        if (maxStaffing !== null && parsedOverride > maxStaffing) {
          errors.operatingDays = `Min staffing override for ${dayOfWeek} exceeds rule max staffing (${maxStaffing}).`;
          break;
        }
        minStaffingOverride = parsedOverride;
      }

      const startOv = parseTimeToDate(
        d.workStartTimeOverride,
        "operatingDays",
        `${dayOfWeek} start override`,
        errors,
        false,
      );
      const endOv = parseTimeToDate(
        d.workEndTimeOverride,
        "operatingDays",
        `${dayOfWeek} end override`,
        errors,
        false,
      );

      if ((startOv.date && !endOv.date) || (!startOv.date && endOv.date)) {
        errors.operatingDays = `Provide both start and end override times for ${dayOfWeek}.`;
        break;
      }

      if (
        startOv.minutes !== null &&
        endOv.minutes !== null
      ) {
        if (!crossesMidnight && endOv.minutes <= startOv.minutes) {
          errors.operatingDays = `${dayOfWeek} end override must be after start override.`;
          break;
        }
        if (crossesMidnight && endOv.minutes === startOv.minutes) {
          errors.operatingDays = `${dayOfWeek} overnight end override cannot equal start override.`;
          break;
        }
      }

      operatingDays.push({
        dayOfWeek,
        isOperating,
        minStaffingOverride: isOperating ? minStaffingOverride : null,
        workStartTimeOverride: isOperating ? startOv.date : null,
        workEndTimeOverride: isOperating ? endOv.date : null,
      });
    }

    if (!errors.operatingDays && seen.size !== 7) {
      errors.operatingDays = "All 7 weekdays must be included in operatingDays.";
    }
    if (!errors.operatingDays && !operatingDays.some((d) => d.isOperating)) {
      errors.operatingDays = "At least one operating weekday must be enabled.";
    }
  }

  throwIfErrors(errors);

  return {
    brandProcessId,
    name,
    isActive,
    effectiveFrom: effectiveFrom!,
    effectiveTo,
    workStartTime: startTime.date!,
    workEndTime: endTime.date!,
    crossesMidnight,
    dailyWorkingHours: Number(dailyWorkingHours.toFixed(2)),
    minStaffing,
    maxStaffing,
    operatesOnSundays,
    operatesOnPublicHolidays,
    maxConsecutiveWorkDays,
    minRestHoursBetweenShift,
    notes,
    operatingDays,
  };
}

// =============================================================================
// 2. HOLIDAY VALIDATOR
// =============================================================================

export interface HolidayPayload {
  name: string;
  date: Date;
  scope: HolidayScope;
  brandId: string | null;
  brandProcessId: string | null;
  isMandatoryOff: boolean;
  description: string | null;
}

export function validateHolidayPayload(raw: unknown): HolidayPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const name = readRequiredString(obj, "name", "Holiday name", errors, 120);
  const date = parseIsoDateStrict(obj.date, "date", "Holiday date", errors, true);

  const scope = (obj.scope ?? HolidayScope.COMPANY_WIDE) as HolidayScope;
  if (!Object.values(HolidayScope).includes(scope)) {
    errors.scope = "Invalid holiday scope.";
  }

  let brandId = readOptionalString(obj, "brandId", 64);
  let brandProcessId = readOptionalString(obj, "brandProcessId", 64);

  if (scope === HolidayScope.COMPANY_WIDE) {
    if (brandId || brandProcessId) {
      errors.scope = "Company-wide holidays cannot target a specific brand or process.";
    }
    brandId = null;
    brandProcessId = null;
  } else if (scope === HolidayScope.BRAND) {
    if (!brandId) {
      errors.brandId = "Brand is required for brand-scoped holidays.";
    }
    if (brandProcessId) {
      errors.brandProcessId = "Brand-scoped holidays cannot target a process.";
    }
    brandProcessId = null;
  } else if (scope === HolidayScope.BRAND_PROCESS) {
    if (!brandProcessId) {
      errors.brandProcessId =
        "Brand & Process is required for brand-process-scoped holidays.";
    }
    if (brandId) {
      errors.brandId = "Brand + Process scope uses its Brand + Process selection only.";
    }
    brandId = null;
  }

  const isMandatoryOff = readBoolean(
    obj,
    "isMandatoryOff",
    "Mandatory-off setting",
    true,
    errors,
  );
  const description = readOptionalString(obj, "description", 500, errors, "Description");

  throwIfErrors(errors);

  return {
    name,
    date: date!,
    scope,
    brandId,
    brandProcessId,
    isMandatoryOff,
    description,
  };
}

// =============================================================================
// 3. WEEKLY OFF PATTERN VALIDATOR
// =============================================================================

export interface WeeklyOffDayInput {
  weekNumberInCycle: number;
  dayOfWeek: DayOfWeek;
  isFullDay: boolean;
}

export interface WeeklyOffPatternPayload {
  employeeId: string;
  patternName: string | null;
  patternType: WeeklyOffPatternType;
  cycleWeeks: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  isActive: boolean;
  notes: string | null;
  offDays: WeeklyOffDayInput[];
}

export function validateWeeklyOffPatternPayload(
  raw: unknown,
): WeeklyOffPatternPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const employeeId = readRequiredString(obj, "employeeId", "Employee", errors, 64);
  const patternName = readOptionalString(obj, "patternName", 120, errors, "Pattern name");

  const patternType = (obj.patternType ?? WeeklyOffPatternType.FIXED) as WeeklyOffPatternType;
  if (!Object.values(WeeklyOffPatternType).includes(patternType)) {
    errors.patternType = "Invalid weekly-off pattern type.";
  }

  const cycleWeeks = Number(obj.cycleWeeks ?? 1);
  if (!Number.isInteger(cycleWeeks) || cycleWeeks < 1 || cycleWeeks > 12) {
    errors.cycleWeeks = "Cycle weeks must be an integer between 1 and 12.";
  } else if (patternType === WeeklyOffPatternType.FIXED && cycleWeeks !== 1) {
    errors.cycleWeeks = "Fixed weekly-off patterns must use a 1-week cycle.";
  } else if (
    (patternType === WeeklyOffPatternType.ALTERNATE ||
      patternType === WeeklyOffPatternType.ROTATIONAL) &&
    cycleWeeks < 2
  ) {
    errors.cycleWeeks = `${patternType === WeeklyOffPatternType.ALTERNATE ? "Alternate" : "Rotational"} patterns require a cycle of at least 2 weeks.`;
  }

  const effectiveFrom = parseIsoDateStrict(
    obj.effectiveFrom,
    "effectiveFrom",
    "Effective from",
    errors,
    true,
  );
  const effectiveTo = parseIsoDateStrict(
    obj.effectiveTo,
    "effectiveTo",
    "Effective to",
    errors,
    false,
  );
  if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
    errors.effectiveTo = "Effective to date cannot be earlier than effective from date.";
  }

  const isActive = readBoolean(obj, "isActive", "Active status", true, errors);
  const notes = readOptionalString(obj, "notes", 1000, errors, "Notes");

  const offDays: WeeklyOffDayInput[] = [];
  if (!Array.isArray(obj.offDays) || obj.offDays.length === 0) {
    errors.offDays = "Select at least one weekly-off day in the pattern.";
  } else {
    const seen = new Set<string>();
    for (const rawItem of obj.offDays) {
      if (!rawItem || typeof rawItem !== "object") {
        errors.offDays = "Invalid weekly-off day entry.";
        break;
      }
      const d = rawItem as Record<string, unknown>;
      const weekNumberInCycle = Number(d.weekNumberInCycle ?? 1);
      const dayOfWeek = d.dayOfWeek as DayOfWeek;
      const isFullDay = readBoolean(
        d,
        "isFullDay",
        "Full-day setting",
        true,
        errors,
      );

      if (
        !Number.isInteger(weekNumberInCycle) ||
        weekNumberInCycle < 1 ||
        weekNumberInCycle > (Number.isInteger(cycleWeeks) ? cycleWeeks : 12)
      ) {
        errors.offDays = `Week number ${weekNumberInCycle} is outside the ${cycleWeeks}-week cycle.`;
        break;
      }
      if (!ORDERED_DAYS.includes(dayOfWeek)) {
        errors.offDays = "Invalid weekday selected in pattern.";
        break;
      }
      const key = `${weekNumberInCycle}:${dayOfWeek}`;
      if (seen.has(key)) {
        errors.offDays = `Duplicate entry for Week ${weekNumberInCycle} ${dayOfWeek}.`;
        break;
      }
      seen.add(key);
      offDays.push({ weekNumberInCycle, dayOfWeek, isFullDay });
    }
  }

  if (!errors.offDays && Number.isInteger(cycleWeeks)) {
    const missingWeek = Array.from({ length: cycleWeeks }, (_, index) => index + 1)
      .find((week) => !offDays.some((day) => day.weekNumberInCycle === week));
    if (missingWeek) {
      errors.offDays = `Select at least one off day in cycle week ${missingWeek}.`;
    }
  }

  throwIfErrors(errors);

  return {
    employeeId,
    patternName,
    patternType,
    cycleWeeks,
    effectiveFrom: effectiveFrom!,
    effectiveTo,
    isActive,
    notes,
    offDays,
  };
}

// =============================================================================
// 4. LEAVE REQUEST VALIDATOR
// =============================================================================

export interface LeaveCreatePayload {
  employeeId: string;
  leaveType: LeaveType;
  startDate: Date;
  endDate: Date;
  isHalfDay: boolean;
  totalDays: number;
  reason: string;
  compOffId: string | null;
}

export function validateLeaveCreatePayload(raw: unknown): LeaveCreatePayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const employeeId = readRequiredString(obj, "employeeId", "Employee", errors, 64);
  const leaveType = obj.leaveType as LeaveType;
  if (!Object.values(LeaveType).includes(leaveType)) {
    errors.leaveType = "Invalid leave type.";
  }

  const startDate = parseIsoDateStrict(
    obj.startDate,
    "startDate",
    "Start date",
    errors,
    true,
  );
  const endDate = parseIsoDateStrict(
    obj.endDate,
    "endDate",
    "End date",
    errors,
    true,
  );
  if (startDate && endDate && endDate < startDate) {
    errors.endDate = "End date cannot be earlier than start date.";
  }

  const isHalfDay = readBoolean(obj, "isHalfDay", "Half-day setting", false, errors);
  if (isHalfDay && startDate && endDate && startDate.getTime() !== endDate.getTime()) {
    errors.isHalfDay = "Half-day leave must start and end on the same date.";
  }

  const reason = readRequiredString(obj, "reason", "Reason", errors, 1000);
  const compOffId = readOptionalString(obj, "compOffId", 64);

  if (compOffId && leaveType !== LeaveType.COMP_OFF) {
    errors.compOffId = "A comp-off credit can only be linked to a COMP_OFF leave request.";
  }
  if (leaveType === LeaveType.COMP_OFF && !compOffId) {
    errors.compOffId = "Select an available comp-off credit for COMP_OFF leave.";
  }
  if (leaveType === LeaveType.COMP_OFF && isHalfDay) {
    errors.isHalfDay = "A comp-off credit covers one full day and cannot be used for half-day leave.";
  }
  if (
    leaveType === LeaveType.COMP_OFF &&
    startDate &&
    endDate &&
    startDate.getTime() !== endDate.getTime()
  ) {
    errors.endDate = "A comp-off credit can cover only one leave date.";
  }

  let totalDays = 0;
  if (startDate && endDate && !errors.endDate && !errors.isHalfDay) {
    totalDays = isHalfDay ? 0.5 : computeInclusiveCalendarDays(startDate, endDate);
  }

  throwIfErrors(errors);

  return {
    employeeId,
    leaveType,
    startDate: startDate!,
    endDate: endDate!,
    isHalfDay,
    totalDays,
    reason,
    compOffId,
  };
}

export interface LeaveReviewPayload {
  status: RequestStatus;
  reviewedById: string | null;
  reviewNotes: string | null;
}

export function validateLeaveReviewPayload(raw: unknown): LeaveReviewPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const status = obj.status as RequestStatus;
  if (
    status !== RequestStatus.APPROVED &&
    status !== RequestStatus.REJECTED &&
    status !== RequestStatus.CANCELLED
  ) {
    errors.status = "Choose approve, reject, or cancel for the leave request.";
  }
  const reviewedById = readOptionalString(obj, "reviewedById", 64);
  const reviewNotes = readOptionalString(obj, "reviewNotes", 1000, errors, "Review notes");

  if (
    (status === RequestStatus.APPROVED || status === RequestStatus.REJECTED) &&
    !reviewedById
  ) {
    errors.reviewedById = "Select a reviewer before approving or rejecting a leave request.";
  }

  throwIfErrors(errors);

  return {
    status,
    reviewedById,
    reviewNotes,
  };
}

// =============================================================================
// 5. COMP-OFF VALIDATOR
// =============================================================================

export interface CompOffCreatePayload {
  employeeId: string;
  earnedDate: Date;
  availableFrom: Date;
  expiresAt: Date | null;
  earnedReason: string | null;
}

export function validateCompOffCreatePayload(raw: unknown): CompOffCreatePayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const employeeId = readRequiredString(obj, "employeeId", "Employee", errors, 64);
  const earnedDate = parseIsoDateStrict(
    obj.earnedDate,
    "earnedDate",
    "Earned date",
    errors,
    true,
  );
  const availableFrom = parseIsoDateStrict(
    obj.availableFrom,
    "availableFrom",
    "Available from date",
    errors,
    true,
  );
  const expiresAt = parseIsoDateStrict(
    obj.expiresAt,
    "expiresAt",
    "Expiry date",
    errors,
    false,
  );

  if (earnedDate && availableFrom && availableFrom < earnedDate) {
    errors.availableFrom = "Available-from date cannot be earlier than earned date.";
  }
  if (availableFrom && expiresAt && expiresAt < availableFrom) {
    errors.expiresAt = "Expiry date cannot be earlier than available-from date.";
  }

  const earnedReason = readOptionalString(obj, "earnedReason", 1000, errors, "Reason");

  throwIfErrors(errors);

  return {
    employeeId,
    earnedDate: earnedDate!,
    availableFrom: availableFrom!,
    expiresAt,
    earnedReason,
  };
}

export interface CompOffTransitionPayload {
  status: CompOffStatus;
  approvedById: string | null;
  approvalNotes: string | null;
  usedDate: Date | null;
  usedLeaveRequestId: string | null;
}

export function validateCompOffTransitionPayload(
  raw: unknown,
): CompOffTransitionPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const status = obj.status as CompOffStatus;
  const actionableStatuses: CompOffStatus[] = [
      CompOffStatus.AVAILABLE,
      CompOffStatus.REJECTED,
      CompOffStatus.USED,
      CompOffStatus.EXPIRED,
    ];
  if (!actionableStatuses.includes(status)) {
    errors.status = "Choose an approval or usage status transition.";
  }

  const approvedById = readOptionalString(obj, "approvedById", 64);
  const approvalNotes = readOptionalString(
    obj,
    "approvalNotes",
    1000,
    errors,
    "Approval notes",
  );
  const usedDate = parseIsoDateStrict(
    obj.usedDate,
    "usedDate",
    "Used date",
    errors,
    false,
  );
  const usedLeaveRequestId = readOptionalString(obj, "usedLeaveRequestId", 64);

  if (
    (status === CompOffStatus.AVAILABLE || status === CompOffStatus.REJECTED) &&
    !approvedById
  ) {
    errors.approvedById = "Select an approver before approving or rejecting a comp-off.";
  }

  if (status === CompOffStatus.USED && !usedDate && !usedLeaveRequestId) {
    errors.usedDate = "Provide a used date or link an approved leave request.";
  }

  throwIfErrors(errors);

  return {
    status,
    approvedById,
    approvalNotes,
    usedDate,
    usedLeaveRequestId,
  };
}
