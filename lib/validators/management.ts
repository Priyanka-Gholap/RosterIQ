import {
  AssignmentRole,
  AssignmentStatus,
  EmploymentType,
  StaffingMode,
} from "@/generated/prisma/browser";
import { ServiceError, type FieldErrors } from "@/lib/errors";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function asObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ServiceError("Invalid JSON request payload.", {
      statusCode: 400,
      code: "INVALID_PAYLOAD",
    });
  }
  return raw as Record<string, unknown>;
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
  maxLen = 500,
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

function parseOptionalDate(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  errors: FieldErrors,
): Date | null {
  const raw = obj[key];
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !ISO_DATE_REGEX.test(raw.trim())) {
    errors[key] = `${label} must be in YYYY-MM-DD format.`;
    return null;
  }
  const parsed = new Date(`${raw.trim()}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    errors[key] = `${label} is not a valid date.`;
    return null;
  }
  return parsed;
}

function throwIfErrors(errors: FieldErrors) {
  if (Object.keys(errors).length > 0) {
    const firstMessage = Object.values(errors)[0] ?? "Validation failed.";
    throw new ServiceError(firstMessage, {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: errors,
    });
  }
}

export interface EmployeePayload {
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  employmentType: EmploymentType;
  isActive: boolean;
  podId: string | null;
  joiningDate: Date | null;
  exitDate: Date | null;
  timezone: string;
  weeklyCapacityHours: number;
  notes: string | null;
}

export function validateEmployeePayload(raw: unknown): EmployeePayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const employeeCode = readRequiredString(obj, "employeeCode", "Employee ID", errors, 40).toUpperCase();
  const name = readRequiredString(obj, "name", "Name", errors, 120);
  const email = readRequiredString(obj, "email", "Email", errors, 160).toLowerCase();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  const designation = readRequiredString(obj, "designation", "Designation", errors, 120);

  const rawEmpType = obj.employmentType ?? EmploymentType.FULL_TIME;
  if (!Object.values(EmploymentType).includes(rawEmpType as EmploymentType)) {
    errors.employmentType = "Invalid employment type.";
  }

  const rawHours = obj.weeklyCapacityHours ?? 40;
  const weeklyCapacityHours = Number(rawHours);
  if (!Number.isFinite(weeklyCapacityHours) || weeklyCapacityHours < 1 || weeklyCapacityHours > 168) {
    errors.weeklyCapacityHours = "Weekly capacity hours must be between 1 and 168.";
  }

  const joiningDate = parseOptionalDate(obj, "joiningDate", "Joining date", errors);
  const exitDate = parseOptionalDate(obj, "exitDate", "Exit date", errors);
  if (joiningDate && exitDate && exitDate < joiningDate) {
    errors.exitDate = "Exit date cannot be earlier than joining date.";
  }

  const timezone = readOptionalString(obj, "timezone", 64, errors, "Timezone") ?? "UTC";
  const podId = readOptionalString(obj, "podId", 64);
  const notes = readOptionalString(obj, "notes", 1000, errors, "Notes");
  const isActive = typeof obj.isActive === "boolean" ? obj.isActive : true;

  throwIfErrors(errors);

  return {
    employeeCode,
    name,
    email,
    designation,
    employmentType: rawEmpType as EmploymentType,
    isActive,
    podId,
    joiningDate,
    exitDate,
    timezone,
    weeklyCapacityHours,
    notes,
  };
}

export interface BrandPayload {
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
}

export function validateBrandPayload(raw: unknown): BrandPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const code = readOptionalString(obj, "code", 40, errors, "Brand code");
  const name = readRequiredString(obj, "name", "Brand name", errors, 120);
  const description = readOptionalString(obj, "description", 1000, errors, "Description");
  const isActive = typeof obj.isActive === "boolean" ? obj.isActive : true;

  throwIfErrors(errors);

  return {
    code: code ? code.toUpperCase() : null,
    name,
    description,
    isActive,
  };
}

export interface BrandProcessConfigPayload {
  processId: string;
  staffingMode: StaffingMode;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
  isActive: boolean;
  notes: string | null;
}

export function validateBrandProcessConfigPayload(raw: unknown): BrandProcessConfigPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const processId = readRequiredString(obj, "processId", "Process", errors, 64);
  const rawMode = obj.staffingMode ?? StaffingMode.DEDICATED;
  if (!Object.values(StaffingMode).includes(rawMode as StaffingMode)) {
    errors.staffingMode = "Invalid staffing mode.";
  }

  const minHeadcount = Number(obj.minHeadcount ?? 1);
  if (!Number.isInteger(minHeadcount) || minHeadcount < 1 || minHeadcount > 500) {
    errors.minHeadcount = "Minimum headcount must be a whole number of at least 1.";
  }

  let maxHeadcount: number | null = null;
  if (obj.maxHeadcount !== undefined && obj.maxHeadcount !== null && obj.maxHeadcount !== "") {
    const parsedMax = Number(obj.maxHeadcount);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 500) {
      errors.maxHeadcount = "Maximum headcount must be a whole number of at least 1.";
    } else if (Number.isInteger(minHeadcount) && parsedMax < minHeadcount) {
      errors.maxHeadcount = "Maximum headcount cannot be less than minimum headcount.";
    } else {
      maxHeadcount = parsedMax;
    }
  }

  const timezone = readOptionalString(obj, "timezone", 64, errors, "Timezone") ?? "UTC";
  const notes = readOptionalString(obj, "notes", 500, errors, "Notes");
  const isActive = typeof obj.isActive === "boolean" ? obj.isActive : true;

  throwIfErrors(errors);

  return {
    processId,
    staffingMode: rawMode as StaffingMode,
    timezone,
    minHeadcount,
    maxHeadcount,
    isActive,
    notes,
  };
}

export interface ProcessPayload {
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
}

export function validateProcessPayload(raw: unknown): ProcessPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const code = readOptionalString(obj, "code", 40, errors, "Process code");
  const name = readRequiredString(obj, "name", "Process name", errors, 120);
  const description = readOptionalString(obj, "description", 1000, errors, "Description");
  const isActive = typeof obj.isActive === "boolean" ? obj.isActive : true;

  throwIfErrors(errors);

  return {
    code: code ? code.toUpperCase() : null,
    name,
    description,
    isActive,
  };
}

export interface PodPayload {
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  leadId: string | null;
  memberIds?: string[];
}

export function validatePodPayload(raw: unknown): PodPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const code = readOptionalString(obj, "code", 40, errors, "Pod code");
  const name = readRequiredString(obj, "name", "Pod name", errors, 120);
  const description = readOptionalString(obj, "description", 1000, errors, "Description");
  const isActive = typeof obj.isActive === "boolean" ? obj.isActive : true;
  const leadId = readOptionalString(obj, "leadId", 64);

  let memberIds: string[] | undefined;
  if (obj.memberIds !== undefined) {
    if (!Array.isArray(obj.memberIds) || obj.memberIds.some((id) => typeof id !== "string")) {
      errors.memberIds = "Member IDs must be an array of employee IDs.";
    } else {
      memberIds = Array.from(new Set(obj.memberIds.map((id) => id.trim()).filter(Boolean)));
    }
  }

  throwIfErrors(errors);

  return {
    code: code ? code.toUpperCase() : null,
    name,
    description,
    isActive,
    leadId,
    memberIds,
  };
}

export interface AssignmentPayload {
  employeeId: string;
  brandProcessId: string;
  role: AssignmentRole;
  status: AssignmentStatus;
  allocationPercentage: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  notes: string | null;
}

export function validateAssignmentPayload(raw: unknown): AssignmentPayload {
  const obj = asObject(raw);
  const errors: FieldErrors = {};

  const employeeId = readRequiredString(obj, "employeeId", "Employee", errors, 64);
  const brandProcessId = readRequiredString(obj, "brandProcessId", "Brand & Process", errors, 64);

  const rawRole = obj.role ?? AssignmentRole.PRIMARY;
  if (!Object.values(AssignmentRole).includes(rawRole as AssignmentRole)) {
    errors.role = "Invalid assignment role.";
  }

  const rawStatus = obj.status ?? AssignmentStatus.ACTIVE;
  if (!Object.values(AssignmentStatus).includes(rawStatus as AssignmentStatus)) {
    errors.status = "Invalid assignment status.";
  }

  const allocationPercentage = Number(obj.allocationPercentage);
  if (
    !Number.isInteger(allocationPercentage) ||
    allocationPercentage < 1 ||
    allocationPercentage > 100
  ) {
    errors.allocationPercentage = "Allocation percentage must be a whole number from 1 to 100.";
  }

  const effectiveFrom = parseOptionalDate(obj, "effectiveFrom", "Effective from", errors);
  if (!effectiveFrom) {
    errors.effectiveFrom = errors.effectiveFrom ?? "Effective from date is required.";
  }
  const effectiveTo = parseOptionalDate(obj, "effectiveTo", "Effective to", errors);

  if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
    errors.effectiveTo = "Effective to date cannot be earlier than effective from date.";
  }

  const notes = readOptionalString(obj, "notes", 1000, errors, "Notes");

  throwIfErrors(errors);

  return {
    employeeId,
    brandProcessId,
    role: rawRole as AssignmentRole,
    status: rawStatus as AssignmentStatus,
    allocationPercentage,
    effectiveFrom: effectiveFrom!,
    effectiveTo,
    notes,
  };
}
