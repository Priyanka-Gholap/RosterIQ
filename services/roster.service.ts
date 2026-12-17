import {
  AssignmentRole,
  HolidayScope,
  RequestStatus,
  RosterChangeType,
  RosterEntryStatus,
  RosterStatus,
  type RosterEntry,
  type Prisma,
} from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { ServiceError } from "@/lib/errors";
import { getPrismaClient, PHASE4_TRANSACTION_MAX_WAIT_MS } from "@/lib/prisma";
import {
  assertAnalysisPublishable,
  assertCanGenerateRoster,
  assertCanPublishRoster,
  reviewStatusForAnalysis,
} from "@/lib/roster-lifecycle";
import {
  analyzeRosterEntries,
  dailyWorkingHoursForDate,
  generateOrganizationMonthlyRoster,
  generateMonthlyRoster,
  proposeRosterEntry,
  proposeRosterEntrySchedule,
  rosterDateString,
  type RosterAnalysis,
  type RosterEngineInput,
  type RosterEntryDraft,
  type RosterExistingEntry,
  type RosterScope,
  type OrganizationRosterGenerationResult,
} from "@/lib/roster-engine";

const rosterSummaryInclude = {
  scopeBrandProcess: {
    include: {
      brand: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
    },
  },
  _count: { select: { entries: true } },
} satisfies Prisma.RosterInclude;

const rosterDetailInclude = {
  scopeBrandProcess: {
    include: {
      brand: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
    },
  },
  approvedBy: {
    select: { id: true, employeeCode: true, name: true },
  },
  publishedBy: {
    select: { id: true, employeeCode: true, name: true },
  },
  entries: {
    include: {
      employee: {
        include: { pod: { select: { id: true, name: true } } },
      },
      brand: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
      assignment: { select: { id: true, role: true, allocationPercentage: true } },
    },
    orderBy: [{ shiftDate: "asc" }, { shiftStart: "asc" }, { employee: { name: "asc" } }],
  },
  changeLogs: {
    orderBy: { changedAt: "desc" },
    take: 150,
  },
} satisfies Prisma.RosterInclude;

type RosterSummaryRecord = Prisma.RosterGetPayload<{ include: typeof rosterSummaryInclude }>;
type RosterDetailRecord = Prisma.RosterGetPayload<{ include: typeof rosterDetailInclude }>;
type RosterDb = ReturnType<typeof getPrismaClient> | Prisma.TransactionClient;

export interface RosterScopeOption {
  id: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: string;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
}

export interface RosterListItem {
  id: string;
  month: number;
  year: number;
  version: number;
  status: RosterStatus;
  title: string | null;
  scopeBrandProcessId: string | null;
  scopeLabel: string;
  entryCount: number;
  createdAt: string;
  publishedAt: string | null;
}

export interface RosterEntryDTO {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  podName: string | null;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  brandProcessId: string | null;
  assignmentId: string | null;
  assignmentRole: AssignmentRole | null;
  shiftDate: string;
  shiftStart: string;
  shiftEnd: string;
  entryStatus: RosterEntryStatus;
  isOverride: boolean;
  notes: string | null;
}

export interface RosterDetailDTO {
  id: string;
  month: number;
  year: number;
  version: number;
  title: string | null;
  status: RosterStatus;
  scopeBrandProcessId: string | null;
  scope: RosterScopeOption | null;
  notes: string | null;
  approvedBy: { id: string; employeeCode: string; name: string } | null;
  approvedAt: string | null;
  publishedBy: { id: string; employeeCode: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  entries: RosterEntryDTO[];
  analysis: RosterAnalysis;
  employees: Array<{
    id: string;
    employeeCode: string;
    name: string;
    podId: string | null;
    podName: string | null;
  }>;
  availableReviewers: Array<{
    id: string;
    employeeCode: string;
    name: string;
    designation: string;
  }>;
  changeLogs: Array<{
    id: string;
    rosterEntryId: string | null;
    changeType: RosterChangeType;
    fieldChanged: string | null;
    previousValue: unknown;
    updatedValue: unknown;
    reason: string;
    actorId: string | null;
    actorName: string | null;
    changedAt: string;
  }>;
}

export interface RegenerationEntryDiffItem {
  employeeId: string;
  employeeName: string;
  shiftDate: string;
  shiftStart: string;
  shiftEnd: string;
  entryStatus: RosterEntryStatus;
  isOverride: boolean;
  reason?: string;
}

export interface RegenerationPreviewDTO {
  rosterId: string;
  title: string | null;
  currentStatus: RosterStatus;
  scopeLabel: string;
  timezone: string;
  preserveManualOverrides: boolean;
  hasManualOverrides: boolean;
  before: {
    scheduledShifts: number;
    coveredSlots: number;
    requiredSlots: number;
    coveragePercentage: number | null;
    criticalConflicts: number;
    warningConflicts: number;
  };
  after: {
    scheduledShifts: number;
    coveredSlots: number;
    requiredSlots: number;
    coveragePercentage: number | null;
    criticalConflicts: number;
    warningConflicts: number;
  };
  summary: {
    preservedCount: number;
    addedCount: number;
    removedCount: number;
    manualOverridesPreserved: number;
    manualOverridesAtRisk: number;
  };
  preservedEntries: RegenerationEntryDiffItem[];
  addedEntries: RegenerationEntryDiffItem[];
  removedEntries: RegenerationEntryDiffItem[];
  manualOverridesAtRisk: RegenerationEntryDiffItem[];
}

export interface RosterWorkspaceDTO {
  scopes: RosterScopeOption[];
  rosters: RosterListItem[];
  preview: {
    scopeBrandProcessId: string;
    analysis: RosterAnalysis;
  } | null;
}

export interface OrganizationRosterGenerationDTO {
  batchId: string;
  month: number;
  year: number;
  rosters: Array<{
    id: string;
    scopeBrandProcessId: string;
    scopeLabel: string;
    version: number;
    status: RosterStatus;
    entryCount: number;
  }>;
  scopes: Array<{
    brandProcessId: string;
    brandName: string;
    processName: string;
    staffingMode: string;
    rosterId: string;
    coveragePercentage: number | null;
    requiredSlots: number;
    coveredSlots: number;
    scheduledShifts: number;
    criticalConflicts: number;
    conflicts: RosterAnalysis["conflicts"];
  }>;
  analysis: RosterAnalysis;
}

function startOfMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1));
}

function endOfMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0));
}

function startOfNextMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 1));
}

function scopeFromRecord(record: {
  id: string;
  brandId: string;
  processId: string;
  isActive: boolean;
  staffingMode: string;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
  brand: { name: string; isActive: boolean };
  process: { name: string; isActive: boolean };
}): RosterScope {
  return {
    id: record.id,
    brandId: record.brandId,
    brandName: record.brand.name,
    brandIsActive: record.brand.isActive,
    processId: record.processId,
    processName: record.process.name,
    processIsActive: record.process.isActive,
    isActive: record.isActive,
    staffingMode: record.staffingMode,
    timezone: record.timezone,
    minHeadcount: record.minHeadcount,
    maxHeadcount: record.maxHeadcount,
  };
}

function scopeOption(scope: RosterScope): RosterScopeOption {
  return {
    id: scope.id,
    brandId: scope.brandId,
    brandName: scope.brandName,
    processId: scope.processId,
    processName: scope.processName,
    staffingMode: scope.staffingMode,
    timezone: scope.timezone,
    minHeadcount: scope.minHeadcount,
    maxHeadcount: scope.maxHeadcount,
  };
}

function scopeLabel(record: RosterSummaryRecord): string {
  if (!record.scopeBrandProcess) return "Organization-wide / legacy";
  return `${record.scopeBrandProcess.brand.name} — ${record.scopeBrandProcess.process.name}`;
}

function listItem(record: RosterSummaryRecord): RosterListItem {
  return {
    id: record.id,
    month: record.month,
    year: record.year,
    version: record.version,
    status: record.status,
    title: record.title,
    scopeBrandProcessId: record.scopeBrandProcessId,
    scopeLabel: scopeLabel(record),
    entryCount: record._count.entries,
    createdAt: record.createdAt.toISOString(),
    publishedAt: record.publishedAt?.toISOString() ?? null,
  };
}

function toRosterEntryDraft(record: Pick<
  RosterEntry,
  | "employeeId"
  | "brandId"
  | "processId"
  | "brandProcessId"
  | "assignmentId"
  | "shiftDate"
  | "shiftStart"
  | "shiftEnd"
  | "entryStatus"
  | "isOverride"
  | "notes"
  | "employeeNameSnapshot"
  | "brandNameSnapshot"
  | "processNameSnapshot"
>): RosterEntryDraft {
  return {
    employeeId: record.employeeId,
    brandId: record.brandId,
    processId: record.processId,
    brandProcessId: record.brandProcessId ?? "",
    assignmentId: record.assignmentId ?? "",
    shiftDate: record.shiftDate,
    shiftStart: record.shiftStart,
    shiftEnd: record.shiftEnd,
    entryStatus: record.entryStatus,
    isOverride: record.isOverride,
    notes: record.notes,
    employeeNameSnapshot: record.employeeNameSnapshot ?? "",
    brandNameSnapshot: record.brandNameSnapshot ?? "",
    processNameSnapshot: record.processNameSnapshot ?? "",
  };
}

function serializeEntry(record: RosterDetailRecord["entries"][number]): RosterEntryDTO {
  return {
    id: record.id,
    employeeId: record.employeeId,
    employeeCode: record.employee.employeeCode,
    employeeName: record.employeeNameSnapshot ?? record.employee.name,
    podName: record.employee.pod?.name ?? null,
    brandId: record.brandId,
    brandName: record.brandNameSnapshot ?? record.brand.name,
    processId: record.processId,
    processName: record.processNameSnapshot ?? record.process.name,
    brandProcessId: record.brandProcessId,
    assignmentId: record.assignmentId,
    assignmentRole: record.assignment?.role ?? null,
    shiftDate: rosterDateString(record.shiftDate),
    shiftStart: record.shiftStart.toISOString(),
    shiftEnd: record.shiftEnd.toISOString(),
    entryStatus: record.entryStatus,
    isOverride: record.isOverride,
    notes: record.notes,
  };
}

function monthInput(year: number, month: number): void {
  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    throw new ServiceError("Year must be between 1900 and 2200.", {
      statusCode: 400,
      code: "INVALID_ROSTER_PERIOD",
      fieldErrors: { year: "Enter a year between 1900 and 2200." },
    });
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new ServiceError("Month must be between 1 and 12.", {
      statusCode: 400,
      code: "INVALID_ROSTER_PERIOD",
      fieldErrors: { month: "Select a month between 1 and 12." },
    });
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ServiceError("Request body must be an object.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  }
  return value as Record<string, unknown>;
}

export function validateRosterGenerationInput(raw: unknown): {
  year: number;
  month: number;
  scopeBrandProcessId: string;
  regenerateRosterId: string | null;
  confirmRegeneration: boolean;
  preserveManualOverrides: boolean;
  reason: string | null;
} {
  const body = asRecord(raw);
  const year = Number(body.year);
  const month = Number(body.month);
  monthInput(year, month);
  const scopeBrandProcessId = typeof body.scopeBrandProcessId === "string"
    ? body.scopeBrandProcessId.trim()
    : "";
  if (!scopeBrandProcessId) {
    throw new ServiceError("Select a Brand–Process scope.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { scopeBrandProcessId: "Choose a Brand–Process." },
    });
  }
  const regenerateRosterId = typeof body.regenerateRosterId === "string"
    ? body.regenerateRosterId.trim() || null
    : null;
  const confirmRegeneration = body.confirmRegeneration === true;
  const preserveManualOverrides = body.preserveManualOverrides !== false;
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : null;
  return {
    year,
    month,
    scopeBrandProcessId,
    regenerateRosterId,
    confirmRegeneration,
    preserveManualOverrides,
    reason,
  };
}

export function validateOrganizationGenerationInput(raw: unknown): { year: number; month: number } {
  const body = asRecord(raw);
  const year = Number(body.year);
  const month = Number(body.month);
  monthInput(year, month);
  return { year, month };
}

export function isExternalRosterEntry(
  record: {
    rosterId: string;
    roster: { status: RosterStatus; scopeBrandProcessId: string | null };
  },
  scopeBrandProcessId: string,
  excludeRosterId?: string,
): boolean {
  return record.roster.status !== RosterStatus.ARCHIVED &&
    record.rosterId !== excludeRosterId &&
    record.roster.scopeBrandProcessId !== scopeBrandProcessId;
}

export async function listRosterWorkspace(params: {
  year: number;
  month: number;
  scopeBrandProcessId?: string;
}): Promise<RosterWorkspaceDTO> {
  monthInput(params.year, params.month);
  const prisma = getPrismaClient();
  const [scopeRecords, rosterRecords, preview] = await Promise.all([
    prisma.brandProcess.findMany({
      where: {
        isActive: true,
        brand: { isActive: true },
        process: { isActive: true },
      },
      include: {
        brand: { select: { id: true, name: true, isActive: true } },
        process: { select: { id: true, name: true, isActive: true } },
      },
      orderBy: [{ brand: { name: "asc" } }, { process: { name: "asc" } }],
    }),
    prisma.roster.findMany({
      where: {
        year: params.year,
        month: params.month,
        scopeBrandProcessId: params.scopeBrandProcessId && params.scopeBrandProcessId !== "all"
          ? params.scopeBrandProcessId
          : undefined,
      },
      include: rosterSummaryInclude,
      orderBy: [{ version: "desc" }, { createdAt: "desc" }],
    }),
    params.scopeBrandProcessId && params.scopeBrandProcessId !== "all"
      ? loadRosterEngineInput(prisma, params.year, params.month, params.scopeBrandProcessId)
          .then((input) => ({ scopeBrandProcessId: params.scopeBrandProcessId!, analysis: generateMonthlyRoster(input).analysis }))
      : Promise.resolve(null),
  ]);
  return {
    scopes: scopeRecords.map((record) => scopeOption(scopeFromRecord(record))),
    rosters: rosterRecords.map(listItem),
    preview,
  };
}

export async function loadRosterEngineInput(
  db: RosterDb,
  year: number,
  month: number,
  scopeBrandProcessId: string,
  excludeRosterId?: string,
): Promise<RosterEngineInput> {
  const first = startOfMonth(year, month);
  const last = endOfMonth(year, month);
  const next = startOfNextMonth(year, month);
  const externalWindowStart = new Date(first.getTime() - 31 * 86_400_000);
  const externalWindowEnd = new Date(next.getTime() + 31 * 86_400_000);
  const externalWorkingRules = {
    where: {
      isActive: true,
      effectiveFrom: { lte: externalWindowEnd },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: externalWindowStart } }],
    },
    select: {
      isActive: true,
      effectiveFrom: true,
      effectiveTo: true,
      workStartTime: true,
      workEndTime: true,
      crossesMidnight: true,
      dailyWorkingHours: true,
      minRestHoursBetweenShift: true,
      operatingDays: true,
    },
  };
  const scopeRecord = await db.brandProcess.findUnique({
    where: { id: scopeBrandProcessId },
    include: {
      brand: { select: { id: true, name: true, isActive: true } },
      process: { select: { id: true, name: true, isActive: true } },
    },
  });
  if (!scopeRecord) {
    throw new ServiceError("The selected Brand–Process configuration was not found.", {
      statusCode: 404,
      code: "SCOPE_NOT_FOUND",
      fieldErrors: { scopeBrandProcessId: "Choose an existing Brand–Process." },
    });
  }

  const assignmentRecords = await db.employeeAssignment.findMany({
    where: {
      brandProcessId: scopeBrandProcessId,
      effectiveFrom: { lte: last },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
    },
    include: {
      employee: {
        include: { pod: { select: { id: true, name: true } } },
      },
    },
    orderBy: [{ role: "asc" }, { employee: { name: "asc" } }, { id: "asc" }],
  });
  const employeeIds = [...new Set(assignmentRecords.map((record) => record.employeeId))];

  const [ruleRecords, holidayRecords, leaveRecords, weeklyOffRecords, externalEntryRecords] = await Promise.all([
    db.workingRule.findMany({
      where: {
        brandProcessId: scopeBrandProcessId,
        isActive: true,
        effectiveFrom: { lte: last },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
      },
      include: { operatingDays: true },
      orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
    }),
    db.holiday.findMany({
      where: {
        date: { gte: first, lte: last },
        OR: [
          { scope: HolidayScope.COMPANY_WIDE },
          { scope: HolidayScope.BRAND, brandId: scopeRecord.brandId },
          { scope: HolidayScope.BRAND_PROCESS, brandProcessId: scopeBrandProcessId },
        ],
      },
      orderBy: [{ date: "asc" }, { name: "asc" }],
    }),
    employeeIds.length === 0
      ? Promise.resolve([])
      : db.leaveRequest.findMany({
          where: {
            employeeId: { in: employeeIds },
            status: RequestStatus.APPROVED,
            startDate: { lte: last },
            endDate: { gte: first },
          },
          include: {
            compOff: {
              select: {
                id: true,
                employeeId: true,
                status: true,
                availableFrom: true,
                expiresAt: true,
                usedDate: true,
                usedLeaveRequestId: true,
              },
            },
          },
        }),
    employeeIds.length === 0
      ? Promise.resolve([])
      : db.weeklyOffPattern.findMany({
          where: {
            employeeId: { in: employeeIds },
            isActive: true,
            effectiveFrom: { lte: last },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
          },
          include: { offDays: true },
        }),
    employeeIds.length === 0
      ? Promise.resolve([])
      : db.rosterEntry.findMany({
          where: {
            employeeId: { in: employeeIds },
            shiftStart: { lt: externalWindowEnd },
            shiftEnd: { gt: externalWindowStart },
          },
          include: {
            roster: {
              select: {
                status: true,
                scopeBrandProcessId: true,
                scopeBrandProcess: { select: { workingRules: externalWorkingRules } },
              },
            },
            brandProcess: { select: { workingRules: externalWorkingRules } },
            assignment: { select: { allocationPercentage: true } },
          },
        }),
  ]);

  const existingEntries: RosterExistingEntry[] = externalEntryRecords
    .filter((record) => isExternalRosterEntry(record, scopeBrandProcessId, excludeRosterId))
    .map((record) => {
      const externalRules = record.brandProcess?.workingRules.length
        ? record.brandProcess.workingRules
        : record.roster.scopeBrandProcess?.workingRules ?? [];
      const applicableRules = externalRules.filter(
        (rule) =>
          rule.isActive &&
          rule.effectiveFrom <= record.shiftDate &&
          (!rule.effectiveTo || rule.effectiveTo >= record.shiftDate),
      );
      const externalRule = applicableRules.length === 1 ? applicableRules[0] : null;
      const workingHours = externalRule
        ? dailyWorkingHoursForDate(
            { ...externalRule, dailyWorkingHours: Number(externalRule.dailyWorkingHours) },
            record.shiftDate,
          )
        : null;

      return {
        id: record.id,
        rosterId: record.rosterId,
        employeeId: record.employeeId,
        brandProcessId: record.brandProcessId ?? record.roster.scopeBrandProcessId,
        shiftDate: record.shiftDate,
        shiftStart: record.shiftStart,
        shiftEnd: record.shiftEnd,
        entryStatus: record.entryStatus,
        rosterStatus: record.roster.status,
        allocationPercentage: record.assignment?.allocationPercentage ?? null,
        workingHours,
        minRestHoursBetweenShift: externalRule?.minRestHoursBetweenShift ?? null,
      };
    });

  return {
    year,
    month,
    scope: scopeFromRecord(scopeRecord),
    rules: ruleRecords.map((rule) => ({
      ...rule,
      dailyWorkingHours: Number(rule.dailyWorkingHours),
    })),
    assignments: assignmentRecords.map((record) => ({
      id: record.id,
      employeeId: record.employeeId,
      brandProcessId: record.brandProcessId,
      role: record.role,
      status: record.status,
      allocationPercentage: record.allocationPercentage,
      effectiveFrom: record.effectiveFrom,
      effectiveTo: record.effectiveTo,
      employee: {
        id: record.employee.id,
        employeeCode: record.employee.employeeCode,
        name: record.employee.name,
        isActive: record.employee.isActive,
        joiningDate: record.employee.joiningDate,
        exitDate: record.employee.exitDate,
        weeklyCapacityHours: Number(record.employee.weeklyCapacityHours),
        podId: record.employee.podId,
        podName: record.employee.pod?.name ?? null,
      },
    })),
    holidays: holidayRecords,
    leaves: leaveRecords.map((leave) => ({
      ...leave,
      compOff: leave.compOff,
    })),
    weeklyOffPatterns: weeklyOffRecords,
    existingEntries,
  };
}

function entryCreateData(rosterId: string, entry: RosterEntryDraft): Prisma.RosterEntryCreateManyInput {
  return {
    rosterId,
    employeeId: entry.employeeId,
    brandId: entry.brandId,
    processId: entry.processId,
    brandProcessId: entry.brandProcessId,
    assignmentId: entry.assignmentId || null,
    shiftDate: entry.shiftDate,
    shiftStart: entry.shiftStart,
    shiftEnd: entry.shiftEnd,
    entryStatus: entry.entryStatus,
    isOverride: entry.isOverride,
    notes: entry.notes,
    employeeNameSnapshot: entry.employeeNameSnapshot,
    brandNameSnapshot: entry.brandNameSnapshot,
    processNameSnapshot: entry.processNameSnapshot,
  };
}

function serializeDetail(
  record: RosterDetailRecord,
  input: RosterEngineInput,
): RosterDetailDTO {
  const entryDrafts = record.entries.map(toRosterEntryDraft);
  const analysis = analyzeRosterEntries(input, entryDrafts);
  const employeeMap = new Map<string, RosterDetailDTO["employees"][number]>();
  for (const entry of record.entries) {
    employeeMap.set(entry.employeeId, {
      id: entry.employeeId,
      employeeCode: entry.employee.employeeCode,
      name: entry.employeeNameSnapshot ?? entry.employee.name,
      podId: entry.employee.podId,
      podName: entry.employee.pod?.name ?? null,
    });
  }
  for (const assignment of input.assignments) {
    if (!employeeMap.has(assignment.employeeId)) {
      employeeMap.set(assignment.employeeId, {
        id: assignment.employee.id,
        employeeCode: assignment.employee.employeeCode,
        name: assignment.employee.name,
        podId: assignment.employee.podId,
        podName: assignment.employee.podName,
      });
    }
  }
  const scope = record.scopeBrandProcess
    ? scopeOption({
        id: record.scopeBrandProcess.id,
        brandId: record.scopeBrandProcess.brandId,
        brandName: record.scopeBrandProcess.brand.name,
        brandIsActive: true,
        processId: record.scopeBrandProcess.processId,
        processName: record.scopeBrandProcess.process.name,
        processIsActive: true,
        isActive: record.scopeBrandProcess.isActive,
        staffingMode: record.scopeBrandProcess.staffingMode,
        timezone: record.scopeBrandProcess.timezone,
        minHeadcount: record.scopeBrandProcess.minHeadcount,
        maxHeadcount: record.scopeBrandProcess.maxHeadcount,
      })
    : null;

  return {
    id: record.id,
    month: record.month,
    year: record.year,
    version: record.version,
    title: record.title,
    status: record.status,
    scopeBrandProcessId: record.scopeBrandProcessId,
    scope,
    notes: record.notes,
    approvedBy: record.approvedBy ?? null,
    approvedAt: record.approvedAt?.toISOString() ?? null,
    publishedBy: record.publishedBy ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    publishedAt: record.publishedAt?.toISOString() ?? null,
    entries: record.entries.map(serializeEntry),
    analysis,
    employees: [...employeeMap.values()]
      .map((employee) => ({
        id: employee.id,
        employeeCode: employee.employeeCode,
        name: employee.name,
        podId: employee.podId,
        podName: employee.podName,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    availableReviewers: [],
    changeLogs: record.changeLogs.map(serializeRosterChangeLog),
  };
}

export function serializeRosterChangeLog(log: {
  id: string;
  rosterEntryId: string | null;
  changeType: RosterChangeType;
  fieldChanged: string | null;
  previousValue: unknown;
  updatedValue: unknown;
  reason: string;
  actorId?: string | null;
  actorName: string | null;
  changedAt: Date;
}): RosterDetailDTO["changeLogs"][number] {
  return {
    id: log.id,
    rosterEntryId: log.rosterEntryId,
    changeType: log.changeType,
    fieldChanged: log.fieldChanged,
    previousValue: log.previousValue ?? null,
    updatedValue: log.updatedValue ?? null,
    reason: log.reason,
    actorId: log.actorId ?? null,
    actorName: log.actorName,
    changedAt: log.changedAt.toISOString(),
  };
}

export async function getRosterDetail(id: string): Promise<RosterDetailDTO> {
  const prisma = getPrismaClient();
  const [record, activeReviewers] = await Promise.all([
    prisma.roster.findUnique({
      where: { id },
      include: rosterDetailInclude,
    }),
    prisma.employee.findMany({
      where: { isActive: true },
      select: { id: true, employeeCode: true, name: true, designation: true },
      orderBy: [{ name: "asc" }],
    }),
  ]);
  if (!record) {
    throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
  }
  const inferredScopes = [...new Set(
    record.entries.map((entry) => entry.brandProcessId).filter((scopeId): scopeId is string => Boolean(scopeId)),
  )];
  const scopeBrandProcessId = record.scopeBrandProcessId ?? (inferredScopes.length === 1 ? inferredScopes[0] : null);
  if (!scopeBrandProcessId) {
    throw new ServiceError(
      "This legacy roster has no single saved Brand–Process scope, so Phase 5 cannot safely validate it.",
      { statusCode: 409, code: "LEGACY_ROSTER_SCOPE_MISSING" },
    );
  }
  const input = await loadRosterEngineInput(prisma, record.year, record.month, scopeBrandProcessId, record.id);
  const detail = serializeDetail(record, input);
  detail.availableReviewers = activeReviewers;
  return detail;
}

function newChangeLog(
  rosterId: string,
  changeType: RosterChangeType,
  reason: string,
  options?: {
    rosterEntryId?: string | null;
    actorId?: string | null;
    actorName?: string | null;
    fieldChanged?: string | null;
    previousValue?: Prisma.InputJsonValue;
    updatedValue?: Prisma.InputJsonValue;
  },
): Prisma.RosterChangeLogCreateManyInput {
  return {
    rosterId,
    rosterEntryId: options?.rosterEntryId ?? null,
    actorId: options?.actorId ?? null,
    actorName: options?.actorName ?? null,
    changeType,
    fieldChanged: options?.fieldChanged ?? null,
    previousValue: options?.previousValue,
    updatedValue: options?.updatedValue,
    reason,
  };
}

async function resolveOptionalActor(
  tx: Prisma.TransactionClient,
  actorIdRaw: unknown,
): Promise<{ actorId: string | null; actorName: string | null }> {
  const actorId = typeof actorIdRaw === "string" && actorIdRaw.trim() ? actorIdRaw.trim() : null;
  if (!actorId) return { actorId: null, actorName: null };
  const actor = await tx.employee.findUnique({
    where: { id: actorId },
    select: { id: true, name: true, employeeCode: true, isActive: true },
  });
  if (!actor || !actor.isActive) {
    throw new ServiceError("Selected actor/reviewer must be an active employee.", {
      statusCode: 400,
      code: "INVALID_ACTOR",
      fieldErrors: { actorId: "Choose an active employee." },
    });
  }
  return { actorId: actor.id, actorName: `${actor.name} (${actor.employeeCode})` };
}

function serializeDetailEntryDrafts(record: RosterDetailRecord): RosterEntryDraft[] {
  return record.entries.map((entry) => ({
    ...toRosterEntryDraft(entry),
    employeeNameSnapshot: entry.employeeNameSnapshot ?? entry.employee.name,
    brandNameSnapshot: entry.brandNameSnapshot ?? entry.brand.name,
    processNameSnapshot: entry.processNameSnapshot ?? entry.process.name,
  }));
}

function titleFor(scope: RosterScope, month: number, year: number): string {
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, 1)));
  return `${scope.brandName} — ${scope.processName} · ${monthName} ${year}`;
}

function entryMatchSignature(entry: {
  employeeId: string;
  shiftDate: Date;
  shiftStart: Date;
  shiftEnd: Date;
  entryStatus: RosterEntryStatus;
}): string {
  return [
    entry.employeeId,
    rosterDateString(entry.shiftDate),
    entry.shiftStart.toISOString(),
    entry.shiftEnd.toISOString(),
    entry.entryStatus,
  ].join("|");
}

function toDiffItem(
  entry: {
    employeeId: string;
    employeeNameSnapshot: string | null;
    shiftDate: Date;
    shiftStart: Date;
    shiftEnd: Date;
    entryStatus: RosterEntryStatus;
    isOverride: boolean;
  },
  reason?: string,
): RegenerationEntryDiffItem {
  return {
    employeeId: entry.employeeId,
    employeeName: entry.employeeNameSnapshot || entry.employeeId,
    shiftDate: rosterDateString(entry.shiftDate),
    shiftStart: entry.shiftStart.toISOString(),
    shiftEnd: entry.shiftEnd.toISOString(),
    entryStatus: entry.entryStatus,
    isOverride: entry.isOverride,
    reason,
  };
}

export interface ComputedRegenerationPlan {
  preserveManualOverrides: boolean;
  preservedIds: Set<string>;
  removedIds: string[];
  addedDrafts: RosterEntryDraft[];
  preview: RegenerationPreviewDTO;
}

export function computeRegenerationPlan(params: {
  rosterId: string;
  title: string | null;
  currentStatus: RosterStatus;
  input: RosterEngineInput;
  existingEntries: Array<
    RosterEntryDraft & {
      id: string;
    }
  >;
  preserveManualOverrides: boolean;
}): ComputedRegenerationPlan {
  const {
    rosterId,
    title,
    currentStatus,
    input,
    existingEntries,
    preserveManualOverrides,
  } = params;

  const activeExisting = existingEntries.filter(
    (e) => e.entryStatus !== RosterEntryStatus.CANCELLED,
  );
  const beforeAnalysis = analyzeRosterEntries(input, existingEntries);
  const freshGenerated = generateMonthlyRoster(input);

  // Determine which manual overrides are valid and should be preserved
  const manualOverrides = activeExisting.filter((e) => e.isOverride);
  const manualOverridesAtRisk: RegenerationEntryDiffItem[] = [];
  const validOverridesToKeep: typeof activeExisting = [];

  if (preserveManualOverrides) {
    for (const overrideEntry of manualOverrides) {
      if (overrideEntry.entryStatus === RosterEntryStatus.SCHEDULED) {
        const singleCheck = analyzeRosterEntries(input, [overrideEntry]);
        const hasEmployeeConflict = singleCheck.conflicts.some(
          (c) =>
            c.severity === "CRITICAL" &&
            (c.employeeId === overrideEntry.employeeId ||
              c.type === "INVALID_WORKING_DAY" ||
              c.type === "HOLIDAY_CONFLICT" ||
              c.type === "INVALID_SHIFT_TIMING"),
        );
        if (hasEmployeeConflict) {
          manualOverridesAtRisk.push(
            toDiffItem(
              overrideEntry,
              singleCheck.conflicts.find((c) => c.severity === "CRITICAL")?.message ??
                "Manual override conflicts with updated rules or availability.",
            ),
          );
        } else {
          validOverridesToKeep.push(overrideEntry);
        }
      }
    }
  }

  // Merge preserved manual overrides with fresh generated entries:
  // If a manual override occupies a date, keep it and replace one fresh entry on that date if over requiredStaff,
  // or keep fresh entries that don't duplicate the same employee+date.
  const targetDrafts: RosterEntryDraft[] = [];
  const overrideByEmpDate = new Set(
    validOverridesToKeep.map((e) => `${e.employeeId}:${rosterDateString(e.shiftDate)}`),
  );
  const overrideCountByDate = new Map<string, number>();
  for (const ov of validOverridesToKeep) {
    if (ov.entryStatus === RosterEntryStatus.SCHEDULED) {
      const d = rosterDateString(ov.shiftDate);
      overrideCountByDate.set(d, (overrideCountByDate.get(d) ?? 0) + 1);
    }
    targetDrafts.push({
      employeeId: ov.employeeId,
      brandId: ov.brandId,
      processId: ov.processId,
      brandProcessId: ov.brandProcessId,
      assignmentId: ov.assignmentId,
      shiftDate: ov.shiftDate,
      shiftStart: ov.shiftStart,
      shiftEnd: ov.shiftEnd,
      entryStatus: ov.entryStatus,
      isOverride: ov.isOverride,
      notes: ov.notes,
      employeeNameSnapshot: ov.employeeNameSnapshot,
      brandNameSnapshot: ov.brandNameSnapshot,
      processNameSnapshot: ov.processNameSnapshot,
    });
  }

  const dayReqMap = new Map(
    freshGenerated.analysis.days.map((d) => [d.date, d.requiredStaff]),
  );
  const addedCountByDate = new Map(overrideCountByDate);
  for (const genEntry of freshGenerated.entries) {
    const dStr = rosterDateString(genEntry.shiftDate);
    if (overrideByEmpDate.has(`${genEntry.employeeId}:${dStr}`)) {
      continue;
    }
    if (genEntry.entryStatus === RosterEntryStatus.SCHEDULED) {
      const currentForDay = addedCountByDate.get(dStr) ?? 0;
      const req = dayReqMap.get(dStr) ?? 0;
      if (currentForDay >= req) continue;
      addedCountByDate.set(dStr, currentForDay + 1);
    }
    targetDrafts.push(genEntry);
  }

  const afterAnalysis = analyzeRosterEntries(input, targetDrafts);

  // Match existing active entries against targetDrafts so unaffected schedules are preserved verbatim
  const remainingTargets = [...targetDrafts];
  const preservedIds = new Set<string>();
  const preservedEntries: RegenerationEntryDiffItem[] = [];
  const removedEntries: RegenerationEntryDiffItem[] = [];
  const removedIds: string[] = [];

  for (const oldEntry of activeExisting) {
    const sig = entryMatchSignature(oldEntry);
    const matchIndex = remainingTargets.findIndex(
      (t) => entryMatchSignature(t) === sig && (t.isOverride === oldEntry.isOverride || !oldEntry.isOverride),
    );
    if (matchIndex >= 0) {
      remainingTargets.splice(matchIndex, 1);
      preservedIds.add(oldEntry.id);
      preservedEntries.push(toDiffItem(oldEntry, oldEntry.isOverride ? "Manual override preserved" : "Unchanged"));
    } else {
      removedIds.push(oldEntry.id);
      removedEntries.push(
        toDiffItem(
          oldEntry,
          oldEntry.isOverride && !preserveManualOverrides
            ? "Manual override replaced by regeneration"
            : "Superseded by updated rules or availability",
        ),
      );
    }
  }

  const addedEntries = remainingTargets.map((t) =>
    toDiffItem(t, "Newly scheduled during regeneration"),
  );

  const preview: RegenerationPreviewDTO = {
    rosterId,
    title,
    currentStatus,
    scopeLabel: `${input.scope.brandName} — ${input.scope.processName}`,
    timezone: input.scope.timezone,
    preserveManualOverrides,
    hasManualOverrides: manualOverrides.length > 0,
    before: {
      scheduledShifts: beforeAnalysis.totalScheduledShifts,
      coveredSlots: beforeAnalysis.coveredSlots,
      requiredSlots: beforeAnalysis.requiredSlots,
      coveragePercentage: beforeAnalysis.coveragePercentage,
      criticalConflicts: beforeAnalysis.conflicts.filter((c) => c.severity === "CRITICAL").length,
      warningConflicts: beforeAnalysis.conflicts.filter((c) => c.severity === "WARNING").length,
    },
    after: {
      scheduledShifts: afterAnalysis.totalScheduledShifts,
      coveredSlots: afterAnalysis.coveredSlots,
      requiredSlots: afterAnalysis.requiredSlots,
      coveragePercentage: afterAnalysis.coveragePercentage,
      criticalConflicts: afterAnalysis.conflicts.filter((c) => c.severity === "CRITICAL").length,
      warningConflicts: afterAnalysis.conflicts.filter((c) => c.severity === "WARNING").length,
    },
    summary: {
      preservedCount: preservedEntries.length,
      addedCount: addedEntries.length,
      removedCount: removedEntries.length,
      manualOverridesPreserved: preservedEntries.filter((e) => e.isOverride).length,
      manualOverridesAtRisk: manualOverridesAtRisk.length,
    },
    preservedEntries,
    addedEntries,
    removedEntries,
    manualOverridesAtRisk,
  };

  return {
    preserveManualOverrides,
    preservedIds,
    removedIds,
    addedDrafts: remainingTargets,
    preview,
  };
}

export async function previewRosterRegeneration(
  rosterId: string,
  options?: { preserveManualOverrides?: boolean },
): Promise<RegenerationPreviewDTO> {
  const { roster, input } = await loadRosterForMutation(rosterId);
  if (roster.status !== RosterStatus.DRAFT && roster.status !== RosterStatus.UNDER_REVIEW) {
    throw new ServiceError("Only an unpublished draft or under-review roster can be regenerated.", {
      statusCode: 409,
      code: "ROSTER_IMMUTABLE",
    });
  }
  const existingEntries = roster.entries.map((entry) => ({
    ...toRosterEntryDraft(entry),
    id: entry.id,
    employeeNameSnapshot: entry.employeeNameSnapshot ?? entry.employee.name,
    brandNameSnapshot: entry.brandNameSnapshot ?? entry.brand.name,
    processNameSnapshot: entry.processNameSnapshot ?? entry.process.name,
  }));
  return computeRegenerationPlan({
    rosterId: roster.id,
    title: roster.title,
    currentStatus: roster.status,
    input,
    existingEntries,
    preserveManualOverrides: options?.preserveManualOverrides !== false,
  }).preview;
}

export async function regenerateRosterControlled(
  rosterId: string,
  raw: unknown,
): Promise<RosterDetailDTO> {
  const body = asRecord(raw);
  if (body.confirmRegeneration !== true) {
    throw new ServiceError(
      "Controlled regeneration requires previewing changes and explicit confirmation (confirmRegeneration: true).",
      { statusCode: 400, code: "CONFIRMATION_REQUIRED" },
    );
  }
  const preserveManualOverrides = body.preserveManualOverrides !== false;
  const reason =
    typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Controlled draft regeneration applied from current rules and availability.";

  const { roster, scopeId } = await loadRosterForMutation(rosterId);
  if (roster.status !== RosterStatus.DRAFT && roster.status !== RosterStatus.UNDER_REVIEW) {
    throw new ServiceError("Only an unpublished draft can be regenerated.", {
      statusCode: 409,
      code: "ROSTER_IMMUTABLE",
    });
  }

  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const current = await tx.roster.findUnique({
      where: { id: rosterId },
      include: rosterDetailInclude,
    });
    if (
      !current ||
      current.scopeBrandProcessId !== scopeId ||
      (current.status !== RosterStatus.DRAFT && current.status !== RosterStatus.UNDER_REVIEW)
    ) {
      throw new ServiceError("The draft changed while regeneration was being prepared. Reload and try again.", {
        statusCode: 409,
        code: "ROSTER_CHANGED",
      });
    }
    const actor = await resolveOptionalActor(tx, body.actorId);
    const input = await loadRosterEngineInput(tx, current.year, current.month, scopeId, rosterId);
    const existingEntries = current.entries.map((entry) => ({
      ...toRosterEntryDraft(entry),
      id: entry.id,
      employeeNameSnapshot: entry.employeeNameSnapshot ?? entry.employee.name,
      brandNameSnapshot: entry.brandNameSnapshot ?? entry.brand.name,
      processNameSnapshot: entry.processNameSnapshot ?? entry.process.name,
    }));
    const plan = computeRegenerationPlan({
      rosterId: current.id,
      title: current.title,
      currentStatus: current.status,
      input,
      existingEntries,
      preserveManualOverrides,
    });

    const entryById = new Map(current.entries.map((e) => [e.id, e]));
    if (plan.removedIds.length > 0) {
      await tx.rosterChangeLog.createMany({
        data: plan.removedIds.map((entryId) => {
          const old = entryById.get(entryId)!;
          return newChangeLog(
            rosterId,
            RosterChangeType.ENTRY_REMOVED,
            `${reason} (Superseded shift)`,
            {
              rosterEntryId: old.id,
              actorId: actor.actorId,
              actorName: actor.actorName,
              fieldChanged: "entryStatus",
              previousValue: {
                employeeId: old.employeeId,
                employeeName: old.employeeNameSnapshot ?? old.employee.name,
                brandName: old.brandNameSnapshot ?? old.brand.name,
                processName: old.processNameSnapshot ?? old.process.name,
                shiftDate: rosterDateString(old.shiftDate),
                shiftStart: old.shiftStart.toISOString(),
                shiftEnd: old.shiftEnd.toISOString(),
                entryStatus: old.entryStatus,
              },
              updatedValue: {
                employeeId: old.employeeId,
                employeeName: old.employeeNameSnapshot ?? old.employee.name,
                shiftDate: rosterDateString(old.shiftDate),
                entryStatus: RosterEntryStatus.CANCELLED,
              },
            },
          );
        }),
      });
      await tx.rosterEntry.updateMany({
        where: { id: { in: plan.removedIds } },
        data: { entryStatus: RosterEntryStatus.CANCELLED },
      });
    }

    if (plan.addedDrafts.length > 0) {
      const createdEntries = await tx.rosterEntry.createManyAndReturn({
        data: plan.addedDrafts.map((entry) => entryCreateData(rosterId, entry)),
        select: {
          id: true,
          employeeId: true,
          employeeNameSnapshot: true,
          brandNameSnapshot: true,
          processNameSnapshot: true,
          shiftDate: true,
          shiftStart: true,
          shiftEnd: true,
          entryStatus: true,
        },
      });
      await tx.rosterChangeLog.createMany({
        data: createdEntries.map((created) =>
          newChangeLog(
            rosterId,
            RosterChangeType.ENTRY_ADDED,
            `${reason} (Added shift)`,
            {
              rosterEntryId: created.id,
              actorId: actor.actorId,
              actorName: actor.actorName,
              fieldChanged: "entry",
              updatedValue: {
                employeeId: created.employeeId,
                employeeName: created.employeeNameSnapshot,
                brandName: created.brandNameSnapshot,
                processName: created.processNameSnapshot,
                shiftDate: rosterDateString(created.shiftDate),
                shiftStart: created.shiftStart.toISOString(),
                shiftEnd: created.shiftEnd.toISOString(),
                entryStatus: created.entryStatus,
              },
            },
          ),
        ),
      });
    }

    await tx.roster.update({
      where: { id: rosterId },
      data: {
        status: RosterStatus.DRAFT,
        approvedById: null,
        approvedAt: null,
        publishedById: null,
        publishedAt: null,
        updatedAt: new Date(),
      },
    });
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        rosterId,
        RosterChangeType.STATUS_CHANGED,
        reason,
        {
          actorId: actor.actorId,
          actorName: actor.actorName,
          fieldChanged: "regeneration",
          previousValue: {
            status: current.status,
            ...plan.preview.before,
          },
          updatedValue: {
            status: RosterStatus.DRAFT,
            ...plan.preview.after,
            preserved: plan.preview.summary.preservedCount,
            added: plan.preview.summary.addedCount,
            removed: plan.preview.summary.removedCount,
          },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });

  return getRosterDetail(rosterId);
}

export async function generateRoster(raw: unknown): Promise<RosterDetailDTO> {
  const {
    year,
    month,
    scopeBrandProcessId,
    regenerateRosterId,
    confirmRegeneration,
    preserveManualOverrides,
    reason,
  } = validateRosterGenerationInput(raw);

  if (regenerateRosterId) {
    const existing = await getPrismaClient().roster.findUnique({
      where: { id: regenerateRosterId },
      select: { id: true, year: true, month: true, scopeBrandProcessId: true },
    });
    if (
      !existing ||
      existing.year !== year ||
      existing.month !== month ||
      existing.scopeBrandProcessId !== scopeBrandProcessId
    ) {
      throw new ServiceError("The draft selected for regeneration does not match this period and scope.", {
        statusCode: 409,
        code: "REGENERATION_SCOPE_MISMATCH",
      });
    }
    return regenerateRosterControlled(regenerateRosterId, {
      confirmRegeneration,
      preserveManualOverrides,
      reason: reason ?? undefined,
    });
  }

  const prisma = getPrismaClient();
  const input = await loadRosterEngineInput(prisma, year, month, scopeBrandProcessId);
  const generated = generateMonthlyRoster(input);

  const existingDraft = await prisma.roster.findFirst({
    where: {
      year,
      month,
      scopeBrandProcessId,
      status: { in: [RosterStatus.DRAFT, RosterStatus.UNDER_REVIEW] },
    },
    orderBy: { version: "desc" },
    select: { id: true },
  });
  if (existingDraft) {
    throw new ServiceError("A draft already exists for this month and Brand–Process. Open it or explicitly regenerate it.", {
      statusCode: 409,
      code: "DRAFT_ALREADY_EXISTS",
    });
  }

  const rosterId = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.roster.findFirst({
      where: {
        year,
        month,
        scopeBrandProcessId,
        status: { in: [RosterStatus.DRAFT, RosterStatus.UNDER_REVIEW] },
      },
      select: { id: true },
    });
    const published = await tx.roster.findFirst({
      where: {
        year,
        month,
        scopeBrandProcessId,
        status: RosterStatus.PUBLISHED,
      },
      select: { id: true, version: true },
    });
    assertCanGenerateRoster({
      draftExists: Boolean(duplicate),
      publishedVersion: published?.version ?? null,
    });

    const latest = await tx.roster.aggregate({
      where: { year, month },
      _max: { version: true },
    });
    const version = (latest._max.version ?? 0) + 1;
    const created = await tx.roster.create({
      data: {
        year,
        month,
        version,
        scopeBrandProcessId,
        title: titleFor(input.scope, month, year),
        status: RosterStatus.DRAFT,
      },
      select: { id: true },
    });
    if (generated.entries.length > 0) {
      await tx.rosterEntry.createMany({
        data: generated.entries.map((entry) => entryCreateData(created.id, entry)),
      });
    }
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        created.id,
        RosterChangeType.ROSTER_CREATED,
        "Draft generated by the deterministic Phase 5 scheduler.",
        {
          updatedValue: {
            scopeBrandProcessId,
            year,
            month,
            version,
            scheduledShifts: generated.analysis.totalScheduledShifts,
            workingDays: generated.analysis.workingDays,
            coveredDays: generated.analysis.coveredDays,
            coveragePercentage: generated.analysis.coveragePercentage,
            conflicts: generated.analysis.conflicts.length,
          },
        },
      ),
    });
    return created.id;
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });

  return getRosterDetail(rosterId);
}

export async function generateOrganizationRoster(raw: unknown): Promise<OrganizationRosterGenerationDTO> {
  const { year, month } = validateOrganizationGenerationInput(raw);
  const prisma = getPrismaClient();
  const scopeRecords = await prisma.brandProcess.findMany({
    where: {
      isActive: true,
      brand: { isActive: true },
      process: { isActive: true },
    },
    include: {
      brand: { select: { id: true, name: true, isActive: true } },
      process: { select: { id: true, name: true, isActive: true } },
    },
    orderBy: [{ brand: { name: "asc" } }, { process: { name: "asc" } }, { id: "asc" }],
  });
  if (scopeRecords.length === 0) {
    throw new ServiceError("No active Brand–Process configurations are available for organization-wide generation.", {
      statusCode: 409,
      code: "NO_ACTIVE_ROSTER_SCOPES",
    });
  }

  const scopeIds = scopeRecords.map((scope) => scope.id);
  const blockedRosters = await prisma.roster.findMany({
    where: {
      year,
      month,
      OR: [
        { scopeBrandProcessId: { in: scopeIds } },
        { scopeBrandProcessId: null },
      ],
      status: { in: [RosterStatus.DRAFT, RosterStatus.UNDER_REVIEW, RosterStatus.PUBLISHED] },
    },
    include: {
      scopeBrandProcess: {
        include: {
          brand: { select: { name: true } },
          process: { select: { name: true } },
        },
      },
    },
    orderBy: { version: "desc" },
  });
  if (blockedRosters.length > 0) {
    const labels = [...new Set(blockedRosters.map((roster) =>
      roster.scopeBrandProcess
        ? `${roster.scopeBrandProcess.brand.name} — ${roster.scopeBrandProcess.process.name}`
        : "an existing roster",
    ))];
    throw new ServiceError(
      `Organization-wide generation stopped before creating drafts because an active draft or published roster already exists for: ${labels.join(", ")}. Archive published versions or resolve drafts, then try again.`,
      { statusCode: 409, code: "ORGANIZATION_ROSTER_EXISTS" },
    );
  }

  const inputs: RosterEngineInput[] = [];
  for (const scope of scopeRecords) {
    inputs.push(await loadRosterEngineInput(prisma, year, month, scope.id));
  }
  const generated: OrganizationRosterGenerationResult = generateOrganizationMonthlyRoster(inputs);
  const batchId = randomUUID();
  const createdRosters = await prisma.$transaction(async (tx) => {
    const concurrentRosters = await tx.roster.findMany({
      where: {
        year,
        month,
        OR: [
          { scopeBrandProcessId: { in: scopeIds } },
          { scopeBrandProcessId: null },
        ],
        status: { in: [RosterStatus.DRAFT, RosterStatus.UNDER_REVIEW, RosterStatus.PUBLISHED] },
      },
      select: { scopeBrandProcessId: true },
    });
    if (concurrentRosters.length > 0) {
      throw new ServiceError("A roster was created for one of these scopes while organization-wide generation was running. No drafts were created; reload and review the period.", {
        statusCode: 409,
        code: "ORGANIZATION_ROSTER_CHANGED",
      });
    }
    const latest = await tx.roster.aggregate({ where: { year, month }, _max: { version: true } });
    const firstVersion = (latest._max.version ?? 0) + 1;
    const createdRecords = await tx.roster.createManyAndReturn({
      data: generated.scopes.map((result, index) => ({
        year,
        month,
        version: firstVersion + index,
        scopeBrandProcessId: result.scope.id,
        title: titleFor(result.scope, month, year),
        status: RosterStatus.DRAFT,
      })),
      select: { id: true, scopeBrandProcessId: true, version: true, status: true },
    });
    const rosterByScope = new Map(createdRecords.map((roster) => [roster.scopeBrandProcessId!, roster]));
    const generatedByScope = new Map(generated.scopes.map((result) => [result.scope.id, result]));
    const entryData = generated.scopes.flatMap((result) => {
      const roster = rosterByScope.get(result.scope.id);
      return roster ? result.entries.map((entry) => entryCreateData(roster.id, entry)) : [];
    });
    for (let offset = 0; offset < entryData.length; offset += 500) {
      await tx.rosterEntry.createMany({ data: entryData.slice(offset, offset + 500) });
    }
    await tx.rosterChangeLog.createMany({
      data: createdRecords.map((roster) => {
        const scopeId = roster.scopeBrandProcessId!;
        const result = generatedByScope.get(scopeId)!;
        return newChangeLog(
          roster.id,
          RosterChangeType.ROSTER_CREATED,
          "Draft generated as part of a coordinated organization-wide monthly schedule.",
          {
            updatedValue: {
              batchId,
              generationMode: "ORGANIZATION_WIDE",
              scopeBrandProcessId: scopeId,
              year,
              month,
              version: roster.version,
              scheduledShifts: result.analysis.totalScheduledShifts,
              criticalConflicts: result.analysis.conflicts.filter((item) => item.severity === "CRITICAL").length,
            },
          },
        );
      }),
    });
    return generated.scopes.flatMap((result) => {
      const roster = rosterByScope.get(result.scope.id);
      return roster
        ? [{
            id: roster.id,
            scopeBrandProcessId: result.scope.id,
            scopeLabel: `${result.scope.brandName} — ${result.scope.processName}`,
            version: roster.version,
            status: roster.status,
            entryCount: result.entries.length,
          }]
        : [];
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });

  const createdByScope = new Map(createdRosters.map((roster) => [roster.scopeBrandProcessId, roster]));
  return {
    batchId,
    month,
    year,
    rosters: createdRosters,
    scopes: generated.scopes.map((result) => {
      const roster = createdByScope.get(result.scope.id)!;
      return {
        brandProcessId: result.scope.id,
        brandName: result.scope.brandName,
        processName: result.scope.processName,
        staffingMode: result.scope.staffingMode,
        rosterId: roster.id,
        coveragePercentage: result.analysis.coveragePercentage,
        requiredSlots: result.analysis.requiredSlots,
        coveredSlots: result.analysis.coveredSlots,
        scheduledShifts: result.analysis.totalScheduledShifts,
        criticalConflicts: result.analysis.conflicts.filter((item) => item.severity === "CRITICAL").length,
        conflicts: result.analysis.conflicts,
      };
    }),
    analysis: generated.analysis,
  };
}

async function loadRosterForMutation(id: string) {
  const prisma = getPrismaClient();
  const roster = await prisma.roster.findUnique({
    where: { id },
    include: rosterDetailInclude,
  });
  if (!roster) throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
  const scopeId = roster.scopeBrandProcessId ?? [...new Set(
    roster.entries.map((entry) => entry.brandProcessId).filter((value): value is string => Boolean(value)),
  )][0];
  if (!scopeId || (roster.scopeBrandProcessId === null && new Set(roster.entries.map((entry) => entry.brandProcessId)).size > 1)) {
    throw new ServiceError("This roster has no unambiguous Brand–Process scope.", {
      statusCode: 409,
      code: "LEGACY_ROSTER_SCOPE_MISSING",
    });
  }
  const input = await loadRosterEngineInput(prisma, roster.year, roster.month, scopeId, roster.id);
  return { roster, input, scopeId };
}

export async function validateRoster(id: string): Promise<RosterDetailDTO> {
  const { roster, input } = await loadRosterForMutation(id);
  if (roster.status !== RosterStatus.DRAFT && roster.status !== RosterStatus.UNDER_REVIEW) {
    throw new ServiceError("Only an unpublished draft can be validated.", {
      statusCode: 409,
      code: "ROSTER_IMMUTABLE",
    });
  }
  const analysis = analyzeRosterEntries(input, serializeDetailEntryDrafts(roster));
  const nextStatus = reviewStatusForAnalysis(analysis);
  await getPrismaClient().$transaction(async (tx) => {
    const current = await tx.roster.findUnique({ where: { id }, select: { status: true } });
    if (!current || (current.status !== RosterStatus.DRAFT && current.status !== RosterStatus.UNDER_REVIEW)) {
      throw new ServiceError("Roster status changed while validation was running. Reload and retry.", {
        statusCode: 409,
        code: "ROSTER_CHANGED",
      });
    }
    if (current.status !== nextStatus) {
      await tx.roster.update({ where: { id }, data: { status: nextStatus } });
      await tx.rosterChangeLog.create({
        data: newChangeLog(
          id,
          RosterChangeType.STATUS_CHANGED,
          nextStatus === RosterStatus.UNDER_REVIEW
            ? "Validation passed; roster moved to review-ready status."
            : "Validation found critical conflicts; roster returned to draft.",
          {
            fieldChanged: "status",
            previousValue: { status: current.status },
            updatedValue: {
              status: nextStatus,
              criticalConflicts: analysis.conflicts.filter((item) => item.severity === "CRITICAL").length,
            },
          },
        ),
      });
    }
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(id);
}

export async function approveOrReturnRoster(
  id: string,
  raw: unknown,
): Promise<RosterDetailDTO> {
  const body = asRecord(raw);
  const decision = body.decision === "RETURN_TO_DRAFT" ? "RETURN_TO_DRAFT" : body.decision === "APPROVE" ? "APPROVE" : null;
  if (!decision) {
    throw new ServiceError("Choose either APPROVE or RETURN_TO_DRAFT.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { decision: "Specify APPROVE or RETURN_TO_DRAFT." },
    });
  }
  const actorIdRaw = typeof body.actorId === "string" ? body.actorId.trim() : "";
  if (!actorIdRaw) {
    throw new ServiceError("Select a reviewer for this approval action.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { actorId: "Choose an active employee as reviewer." },
    });
  }
  const notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
  if (decision === "RETURN_TO_DRAFT" && !notes) {
    throw new ServiceError("Provide a reason when returning a roster to draft.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { notes: "Enter review feedback / reason." },
    });
  }

  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const roster = await tx.roster.findUnique({
      where: { id },
      include: { entries: true },
    });
    if (!roster) throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
    if (roster.status !== RosterStatus.UNDER_REVIEW && !(decision === "RETURN_TO_DRAFT" && roster.status === RosterStatus.DRAFT)) {
      throw new ServiceError("Only an UNDER_REVIEW roster can be approved or returned to draft.", {
        statusCode: 409,
        code: "ROSTER_NOT_REVIEW_READY",
      });
    }
    const actor = await resolveOptionalActor(tx, actorIdRaw);
    const scopeId = roster.scopeBrandProcessId ?? [...new Set(
      roster.entries.map((entry) => entry.brandProcessId).filter((value): value is string => Boolean(value)),
    )][0];
    if (!scopeId) {
      throw new ServiceError("This roster has no saved Brand–Process scope.", {
        statusCode: 409,
        code: "LEGACY_ROSTER_SCOPE_MISSING",
      });
    }

    if (decision === "APPROVE") {
      const input = await loadRosterEngineInput(tx, roster.year, roster.month, scopeId, id);
      const analysis = analyzeRosterEntries(input, roster.entries.map(toRosterEntryDraft));
      assertAnalysisPublishable(analysis);

      await tx.roster.update({
        where: { id },
        data: {
          approvedById: actor.actorId,
          approvedAt: new Date(),
          notes: notes ?? roster.notes,
        },
      });
      await tx.rosterChangeLog.create({
        data: newChangeLog(
          id,
          RosterChangeType.STATUS_CHANGED,
          notes ? `Roster approved for publishing: ${notes}` : "Roster approved for publishing after review.",
          {
            actorId: actor.actorId,
            actorName: actor.actorName,
            fieldChanged: "approval",
            previousValue: {
              status: roster.status,
              approvedById: roster.approvedById,
              approvedAt: roster.approvedAt?.toISOString() ?? null,
            },
            updatedValue: {
              status: RosterStatus.UNDER_REVIEW,
              approvedById: actor.actorId,
              approvedByName: actor.actorName,
              approvedAt: new Date().toISOString(),
            },
          },
        ),
      });
    } else {
      await tx.roster.update({
        where: { id },
        data: {
          status: RosterStatus.DRAFT,
          approvedById: null,
          approvedAt: null,
          notes: notes ?? roster.notes,
        },
      });
      await tx.rosterChangeLog.create({
        data: newChangeLog(
          id,
          RosterChangeType.STATUS_CHANGED,
          `Returned to draft during review: ${notes}`,
          {
            actorId: actor.actorId,
            actorName: actor.actorName,
            fieldChanged: "status",
            previousValue: {
              status: roster.status,
              approvedById: roster.approvedById,
            },
            updatedValue: {
              status: RosterStatus.DRAFT,
              approvedById: null,
            },
          },
        ),
      });
    }
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(id);
}

export async function publishRoster(id: string, raw?: unknown): Promise<RosterDetailDTO> {
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const roster = await tx.roster.findUnique({
      where: { id },
      include: { entries: true },
    });
    if (!roster) throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
    const scopeId = roster.scopeBrandProcessId ?? [...new Set(
      roster.entries.map((entry) => entry.brandProcessId).filter((value): value is string => Boolean(value)),
    )][0];
    if (!scopeId) {
      throw new ServiceError("This roster has no saved Brand–Process scope and cannot be published.", {
        statusCode: 409,
        code: "LEGACY_ROSTER_SCOPE_MISSING",
      });
    }

    const alreadyPublished = await tx.roster.findFirst({
      where: {
        id: { not: id },
        year: roster.year,
        month: roster.month,
        scopeBrandProcessId: scopeId,
        status: RosterStatus.PUBLISHED,
      },
      select: { id: true, version: true },
    });
    assertCanPublishRoster({
      status: roster.status,
      otherPublishedVersion: alreadyPublished?.version ?? null,
    });

    const input = await loadRosterEngineInput(tx, roster.year, roster.month, scopeId, id);
    const analysis = analyzeRosterEntries(
      input,
      roster.entries.map(toRosterEntryDraft),
    );
    assertAnalysisPublishable(analysis);

    const actor = await resolveOptionalActor(tx, body.publishedById ?? body.actorId);
    const now = new Date();
    const updated = await tx.roster.updateMany({
      where: { id, status: RosterStatus.UNDER_REVIEW },
      data: {
        status: RosterStatus.PUBLISHED,
        publishedAt: now,
        publishedById: actor.actorId ?? roster.publishedById,
        approvedById: roster.approvedById ?? actor.actorId,
        approvedAt: roster.approvedAt ?? (actor.actorId ? now : null),
      },
    });
    if (updated.count !== 1) {
      throw new ServiceError("Roster status changed before it could be published. Reload and retry.", {
        statusCode: 409,
        code: "ROSTER_CHANGED",
      });
    }
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        id,
        RosterChangeType.PUBLISHED,
        "Roster passed server-side validation and was published.",
        {
          actorId: actor.actorId,
          actorName: actor.actorName,
          fieldChanged: "status",
          previousValue: { status: RosterStatus.UNDER_REVIEW },
          updatedValue: { status: RosterStatus.PUBLISHED, publishedAt: now.toISOString() },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(id);
}

function validateRosterEntryInput(raw: unknown): { employeeId: string; shiftDate: string } {
  const body = asRecord(raw);
  const employeeId = typeof body.employeeId === "string" ? body.employeeId.trim() : "";
  const shiftDate = typeof body.shiftDate === "string" ? body.shiftDate.trim() : "";
  if (!employeeId) {
    throw new ServiceError("Select an employee.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { employeeId: "Choose an employee." },
    });
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(shiftDate);
  if (!match) {
    throw new ServiceError("Shift date must be a valid calendar date.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { shiftDate: "Enter a valid date in YYYY-MM-DD format." },
    });
  }
  const date = new Date(`${shiftDate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || rosterDateString(date) !== shiftDate) {
    throw new ServiceError("Shift date must be a valid calendar date.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { shiftDate: "Enter a valid date in YYYY-MM-DD format." },
    });
  }
  return { employeeId, shiftDate };
}

export interface RosterScheduleEditInput {
  shiftDate: string;
  startTime: string;
  endTime: string;
}

export function validateRosterScheduleEditInput(raw: unknown): RosterScheduleEditInput {
  const body = asRecord(raw);
  const shiftDate = typeof body.shiftDate === "string" ? body.shiftDate.trim() : "";
  const startTime = typeof body.startTime === "string" ? body.startTime.trim() : "";
  const endTime = typeof body.endTime === "string" ? body.endTime.trim() : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(shiftDate) ? new Date(`${shiftDate}T00:00:00.000Z`) : null;
  if (!date || !Number.isFinite(date.getTime()) || rosterDateString(date) !== shiftDate) {
    throw new ServiceError("Choose a valid shift date.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { shiftDate: "Enter a real date in YYYY-MM-DD format." },
    });
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    throw new ServiceError("Enter a valid shift start time.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { startTime: "Use 24-hour HH:mm format." },
    });
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) {
    throw new ServiceError("Enter a valid shift end time.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { endTime: "Use 24-hour HH:mm format." },
    });
  }
  return { shiftDate, startTime, endTime };
}

export function rosterScheduleAuditValues(
  previous: { shiftDate: Date; shiftStart: Date; shiftEnd: Date },
  updated: { shiftDate: Date; shiftStart: Date; shiftEnd: Date },
): { previousValue: Record<string, string>; updatedValue: Record<string, string> } {
  return {
    previousValue: {
      shiftDate: rosterDateString(previous.shiftDate),
      shiftStart: previous.shiftStart.toISOString(),
      shiftEnd: previous.shiftEnd.toISOString(),
    },
    updatedValue: {
      shiftDate: rosterDateString(updated.shiftDate),
      shiftStart: updated.shiftStart.toISOString(),
      shiftEnd: updated.shiftEnd.toISOString(),
    },
  };
}

function assertEditableRoster(status: RosterStatus): void {
  if (status !== RosterStatus.DRAFT && status !== RosterStatus.UNDER_REVIEW) {
    throw new ServiceError("Published and archived rosters are locked. Create a new version for changes.", {
      statusCode: 409,
      code: "ROSTER_IMMUTABLE",
    });
  }
}

export async function addRosterEntry(id: string, raw: unknown): Promise<RosterDetailDTO> {
  const { employeeId, shiftDate } = validateRosterEntryInput(raw);
  const { roster, scopeId } = await loadRosterForMutation(id);
  assertEditableRoster(roster.status);
  if (
    new Date(`${shiftDate}T00:00:00.000Z`).getUTCFullYear() !== roster.year ||
    new Date(`${shiftDate}T00:00:00.000Z`).getUTCMonth() + 1 !== roster.month
  ) {
    throw new ServiceError("Shift date must fall within this roster month.", {
      statusCode: 400,
      code: "SHIFT_OUTSIDE_ROSTER_PERIOD",
      fieldErrors: { shiftDate: "Choose a date within the roster month." },
    });
  }

  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const currentRoster = await tx.roster.findUnique({
      where: { id },
      select: { status: true, year: true, month: true, scopeBrandProcessId: true },
    });
    if (!currentRoster) throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
    assertEditableRoster(currentRoster.status);
    if (currentRoster.scopeBrandProcessId !== scopeId) {
      throw new ServiceError("Roster scope changed during review. Reload the page.", {
        statusCode: 409,
        code: "ROSTER_CHANGED",
      });
    }
    const input = await loadRosterEngineInput(tx, currentRoster.year, currentRoster.month, scopeId, id);
    const records = await tx.rosterEntry.findMany({ where: { rosterId: id } });
    const currentEntries = records.map(toRosterEntryDraft);
    const proposal = proposeRosterEntry(input, employeeId, shiftDate, currentEntries);
    if (!proposal.entry) {
      throw new ServiceError(proposal.reason ?? "This employee cannot be assigned to the selected shift.", {
        statusCode: 409,
        code: "EMPLOYEE_NOT_ELIGIBLE",
      });
    }
    const created = await tx.rosterEntry.create({
      data: {
        ...entryCreateData(id, proposal.entry),
      },
      select: { id: true },
    });
    const actor = await resolveOptionalActor(tx, (raw as Record<string, unknown>)?.actorId);
    const customReason = typeof (raw as Record<string, unknown>)?.reason === "string" &&
      String((raw as Record<string, unknown>).reason).trim()
      ? String((raw as Record<string, unknown>).reason).trim()
      : "An eligible employee shift was added during draft review.";
    if (currentRoster.status === RosterStatus.UNDER_REVIEW) {
      await tx.roster.update({
        where: { id },
        data: { status: RosterStatus.DRAFT, approvedById: null, approvedAt: null },
      });
    }
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        id,
        RosterChangeType.ENTRY_ADDED,
        customReason,
        {
          rosterEntryId: created.id,
          actorId: actor.actorId,
          actorName: actor.actorName,
          fieldChanged: "entry",
          updatedValue: {
            employeeId,
            employeeName: proposal.entry.employeeNameSnapshot,
            brandName: proposal.entry.brandNameSnapshot,
            processName: proposal.entry.processNameSnapshot,
            shiftDate,
            shiftStart: proposal.entry.shiftStart.toISOString(),
            shiftEnd: proposal.entry.shiftEnd.toISOString(),
            entryStatus: RosterEntryStatus.SCHEDULED,
          },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(id);
}

export async function reassignRosterEntry(
  rosterId: string,
  entryId: string,
  raw: unknown,
): Promise<RosterDetailDTO> {
  const body = asRecord(raw);
  const employeeId = typeof body.employeeId === "string" ? body.employeeId.trim() : "";
  if (!employeeId) {
    throw new ServiceError("Select an employee.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { employeeId: "Choose an employee." },
    });
  }
  const { roster, scopeId } = await loadRosterForMutation(rosterId);
  assertEditableRoster(roster.status);
  const original = roster.entries.find((entry) => entry.id === entryId);
  if (!original || original.entryStatus !== RosterEntryStatus.SCHEDULED) {
    throw new ServiceError("Only a scheduled shift can be reassigned.", {
      statusCode: 409,
      code: "ENTRY_NOT_EDITABLE",
    });
  }

  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const currentRoster = await tx.roster.findUnique({
      where: { id: rosterId },
      select: { status: true, year: true, month: true, scopeBrandProcessId: true },
    });
    assertEditableRoster(currentRoster?.status ?? RosterStatus.ARCHIVED);
    if (!currentRoster || currentRoster.scopeBrandProcessId !== scopeId) {
      throw new ServiceError("Roster scope changed during review. Reload the page.", {
        statusCode: 409,
        code: "ROSTER_CHANGED",
      });
    }
    const input = await loadRosterEngineInput(tx, currentRoster.year, currentRoster.month, scopeId, rosterId);
    const records = await tx.rosterEntry.findMany({ where: { rosterId } });
    const currentEntries = records.filter((entry) => entry.id !== entryId).map(toRosterEntryDraft);
    const date = rosterDateString(original.shiftDate);
    const proposal = proposeRosterEntry(input, employeeId, date, currentEntries);
    if (!proposal.entry) {
      throw new ServiceError(proposal.reason ?? "This employee cannot be assigned to the selected shift.", {
        statusCode: 409,
        code: "EMPLOYEE_NOT_ELIGIBLE",
      });
    }
    const updated = await tx.rosterEntry.update({
      where: { id: entryId },
      data: {
        employeeId,
        assignmentId: proposal.entry.assignmentId,
        shiftStart: proposal.entry.shiftStart,
        shiftEnd: proposal.entry.shiftEnd,
        isOverride: true,
        notes: "Reassigned during draft review.",
        employeeNameSnapshot: proposal.entry.employeeNameSnapshot,
      },
      select: { id: true },
    });
    const actor = await resolveOptionalActor(tx, body.actorId);
    const customReason = typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Scheduled employee changed during draft review.";
    if (currentRoster.status === RosterStatus.UNDER_REVIEW) {
      await tx.roster.update({
        where: { id: rosterId },
        data: { status: RosterStatus.DRAFT, approvedById: null, approvedAt: null },
      });
    }
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        rosterId,
        RosterChangeType.ENTRY_UPDATED,
        customReason,
        {
          rosterEntryId: updated.id,
          actorId: actor.actorId,
          actorName: actor.actorName,
          fieldChanged: "employeeId",
          previousValue: {
            employeeId: original.employeeId,
            employeeName: original.employeeNameSnapshot ?? original.employee.name,
            brandName: original.brandNameSnapshot ?? original.brand.name,
            processName: original.processNameSnapshot ?? original.process.name,
            shiftDate: date,
          },
          updatedValue: {
            employeeId,
            employeeName: proposal.entry.employeeNameSnapshot,
            brandName: proposal.entry.brandNameSnapshot,
            processName: proposal.entry.processNameSnapshot,
            shiftDate: date,
          },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(rosterId);
}

export async function editRosterEntrySchedule(
  rosterId: string,
  entryId: string,
  raw: unknown,
): Promise<RosterDetailDTO> {
  const { shiftDate, startTime, endTime } = validateRosterScheduleEditInput(raw);
  const { roster, scopeId } = await loadRosterForMutation(rosterId);
  assertEditableRoster(roster.status);
  const original = roster.entries.find((entry) => entry.id === entryId);
  if (!original || original.entryStatus !== RosterEntryStatus.SCHEDULED) {
    throw new ServiceError("Only a scheduled shift can be moved or edited.", {
      statusCode: 409,
      code: "ENTRY_NOT_EDITABLE",
    });
  }
  const date = new Date(`${shiftDate}T00:00:00.000Z`);
  if (date.getUTCFullYear() !== roster.year || date.getUTCMonth() + 1 !== roster.month) {
    throw new ServiceError("A shift must remain within its roster month.", {
      statusCode: 400,
      code: "SHIFT_OUTSIDE_ROSTER_PERIOD",
      fieldErrors: { shiftDate: "Choose a date within this roster month." },
    });
  }

  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const currentRoster = await tx.roster.findUnique({
      where: { id: rosterId },
      select: { status: true, year: true, month: true, scopeBrandProcessId: true },
    });
    assertEditableRoster(currentRoster?.status ?? RosterStatus.ARCHIVED);
    if (
      !currentRoster ||
      currentRoster.year !== roster.year ||
      currentRoster.month !== roster.month ||
      currentRoster.scopeBrandProcessId !== scopeId
    ) {
      throw new ServiceError("Roster changed during review. Reload it before editing this shift.", {
        statusCode: 409,
        code: "ROSTER_CHANGED",
      });
    }

    const input = await loadRosterEngineInput(tx, currentRoster.year, currentRoster.month, scopeId, rosterId);
    const records = await tx.rosterEntry.findMany({ where: { rosterId } });
    const currentEntries = records.filter((entry) => entry.id !== entryId).map(toRosterEntryDraft);
    const proposal = proposeRosterEntrySchedule(
      input,
      original.employeeId,
      shiftDate,
      startTime,
      endTime,
      currentEntries,
    );
    if (!proposal.entry) {
      throw new ServiceError(proposal.reason ?? "This shift cannot be moved to the selected date.", {
        statusCode: 409,
        code: "SHIFT_NOT_ELIGIBLE",
      });
    }

    const nextDate = proposal.entry.shiftDate;
    const nextStart = proposal.entry.shiftStart;
    const nextEnd = proposal.entry.shiftEnd;
    if (
      rosterDateString(original.shiftDate) === rosterDateString(nextDate) &&
      original.shiftStart.getTime() === nextStart.getTime() &&
      original.shiftEnd.getTime() === nextEnd.getTime()
    ) {
      throw new ServiceError("The shift already uses this date and Working Rule window.", {
        statusCode: 409,
        code: "NO_SCHEDULE_CHANGE",
      });
    }

    const updated = await tx.rosterEntry.update({
      where: { id: entryId },
      data: {
        shiftDate: nextDate,
        shiftStart: nextStart,
        shiftEnd: nextEnd,
        assignmentId: proposal.entry.assignmentId,
        isOverride: true,
        notes: "Shift date and time changed during draft review.",
      },
      select: { id: true },
    });
    const actor = await resolveOptionalActor(tx, (raw as Record<string, unknown>)?.actorId);
    const customReason = typeof (raw as Record<string, unknown>)?.reason === "string" &&
      String((raw as Record<string, unknown>).reason).trim()
      ? String((raw as Record<string, unknown>).reason).trim()
      : "Shift date and time changed during draft review; eligibility, Working Rules, capacity, overlap, rest, and coverage were revalidated.";
    if (currentRoster.status === RosterStatus.UNDER_REVIEW) {
      await tx.roster.update({
        where: { id: rosterId },
        data: { status: RosterStatus.DRAFT, approvedById: null, approvedAt: null },
      });
    }
    const audit = rosterScheduleAuditValues(original, {
      shiftDate: nextDate,
      shiftStart: nextStart,
      shiftEnd: nextEnd,
    });
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        rosterId,
        RosterChangeType.ENTRY_UPDATED,
        customReason,
        {
          rosterEntryId: updated.id,
          actorId: actor.actorId,
          actorName: actor.actorName,
          fieldChanged: "shiftDate,shiftStart,shiftEnd",
          previousValue: {
            ...audit.previousValue,
            employeeId: original.employeeId,
            employeeName: original.employeeNameSnapshot ?? original.employee.name,
            brandName: original.brandNameSnapshot ?? original.brand.name,
            processName: original.processNameSnapshot ?? original.process.name,
          },
          updatedValue: {
            ...audit.updatedValue,
            employeeId: original.employeeId,
            employeeName: original.employeeNameSnapshot ?? original.employee.name,
            brandName: original.brandNameSnapshot ?? original.brand.name,
            processName: original.processNameSnapshot ?? original.process.name,
          },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(rosterId);
}

export async function cancelRosterEntry(rosterId: string, entryId: string): Promise<RosterDetailDTO> {
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const entry = await tx.rosterEntry.findUnique({
      where: { id: entryId },
      include: {
        roster: { select: { id: true, status: true } },
        employee: { select: { name: true } },
        brand: { select: { name: true } },
        process: { select: { name: true } },
      },
    });
    if (!entry || entry.rosterId !== rosterId) {
      throw new ServiceError("Roster entry was not found.", { statusCode: 404, code: "ENTRY_NOT_FOUND" });
    }
    assertEditableRoster(entry.roster.status);
    if (entry.entryStatus === RosterEntryStatus.CANCELLED) return;
    await tx.rosterEntry.update({
      where: { id: entryId },
      data: { entryStatus: RosterEntryStatus.CANCELLED, isOverride: true },
    });
    if (entry.roster.status === RosterStatus.UNDER_REVIEW) {
      await tx.roster.update({
        where: { id: rosterId },
        data: { status: RosterStatus.DRAFT, approvedById: null, approvedAt: null },
      });
    }
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        rosterId,
        RosterChangeType.ENTRY_REMOVED,
        "Shift cancelled during draft review; the record is retained for audit history.",
        {
          rosterEntryId: entryId,
          fieldChanged: "entryStatus",
          previousValue: {
            employeeId: entry.employeeId,
            employeeName: entry.employeeNameSnapshot ?? entry.employee.name,
            brandName: entry.brandNameSnapshot ?? entry.brand.name,
            processName: entry.processNameSnapshot ?? entry.process.name,
            shiftDate: rosterDateString(entry.shiftDate),
            shiftStart: entry.shiftStart.toISOString(),
            shiftEnd: entry.shiftEnd.toISOString(),
            entryStatus: entry.entryStatus,
          },
          updatedValue: {
            employeeId: entry.employeeId,
            employeeName: entry.employeeNameSnapshot ?? entry.employee.name,
            brandName: entry.brandNameSnapshot ?? entry.brand.name,
            processName: entry.processNameSnapshot ?? entry.process.name,
            shiftDate: rosterDateString(entry.shiftDate),
            entryStatus: RosterEntryStatus.CANCELLED,
          },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(rosterId);
}

export async function archivePublishedRoster(id: string): Promise<RosterDetailDTO> {
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const roster = await tx.roster.findUnique({ where: { id }, select: { status: true } });
    if (!roster) throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
    if (roster.status !== RosterStatus.PUBLISHED) {
      throw new ServiceError("Only a published roster can be archived through this workflow.", {
        statusCode: 409,
        code: "ROSTER_NOT_PUBLISHED",
      });
    }
    await tx.roster.update({ where: { id }, data: { status: RosterStatus.ARCHIVED } });
    await tx.rosterChangeLog.create({
      data: newChangeLog(
        id,
        RosterChangeType.ARCHIVED,
        "Published roster was archived explicitly to allow a controlled replacement version.",
        {
          fieldChanged: "status",
          previousValue: { status: RosterStatus.PUBLISHED },
          updatedValue: { status: RosterStatus.ARCHIVED },
        },
      ),
    });
  }, { isolationLevel: "Serializable", maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS, timeout: 45_000 });
  return getRosterDetail(id);
}


