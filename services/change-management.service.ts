import {
  AssignmentStatus,
  DayOfWeek,
  HolidayScope,
  LeaveType,
  RequestStatus,
  RosterEntryStatus,
  RosterStatus,
} from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import { getPrismaClient } from "@/lib/prisma";
import {
  analyzeRosterEntries,
  formatCoveragePercentage,
  generateOrganizationMonthlyRoster,
  rosterDateString,
  type RosterConflict,
  type RosterEmployee,
  type RosterEngineInput,
  type RosterEntryDraft,
} from "@/lib/roster-engine";
import {
  rankBackupCandidates,
  type BackupCandidateSuggestion,
  type BackupSuggestionReport,
} from "@/lib/backup-suggestions";
import { loadOrganizationEngineInputs, resolvePeriodOrLatest } from "@/services/roster-analytics.service";
import { loadRosterEngineInput } from "@/services/roster.service";

export type AvailabilityImpactChange =
  | {
      type: "EMPLOYEE_UNAVAILABLE";
      employeeId: string;
      startDate?: string;
      endDate?: string;
    }
  | {
      type: "EMPLOYEE_LEAVE";
      employeeId: string;
      startDate: string;
      endDate: string;
      leaveType?: LeaveType;
      isHalfDay?: boolean;
    }
  | {
      type: "WEEKLY_OFF_CHANGE";
      employeeId: string;
      daysOfWeek: DayOfWeek[];
    }
  | {
      type: "HOLIDAY_ADDED";
      name: string;
      date: string;
      scope: HolidayScope;
      brandId?: string;
      brandProcessId?: string;
      isMandatoryOff?: boolean;
    };

export interface AffectedSavedShiftItem {
  entryId: string;
  rosterId: string;
  rosterTitle: string;
  rosterStatus: RosterStatus;
  brandProcessId: string;
  brandName: string;
  processName: string;
  employeeId: string;
  employeeName: string;
  shiftDate: string;
  shiftStart: string;
  shiftEnd: string;
  impactReason: string;
}

export interface CoverageGapWithBackups {
  brandProcessId: string;
  brandName: string;
  processName: string;
  date: string;
  requiredStaff: number;
  beforeScheduled: number;
  afterScheduled: number;
  shortfall: number;
  backupSuggestions: BackupCandidateSuggestion[];
}

export interface AvailabilityImpactResult {
  year: number;
  month: number;
  changeSummary: string;
  readOnlyNotice: string;
  affectedBrands: Array<{ brandId: string; brandName: string }>;
  affectedProcesses: Array<{ processId: string; processName: string }>;
  affectedEmployees: Array<{ employeeId: string; employeeName: string; reason: string }>;
  affectedSavedShifts: AffectedSavedShiftItem[];
  coverageGaps: CoverageGapWithBackups[];
  before: {
    requiredSlots: number;
    coveredSlots: number;
    uncoveredSlots: number;
    coveragePercentage: number | null;
    coverageLabel: string;
    criticalConflicts: number;
  };
  after: {
    requiredSlots: number;
    coveredSlots: number;
    uncoveredSlots: number;
    coveragePercentage: number | null;
    coverageLabel: string;
    criticalConflicts: number;
  };
  scopeImpacts: Array<{
    brandProcessId: string;
    brandName: string;
    processName: string;
    savedBrokenShifts: number;
    beforeCovered: number;
    beforeRequired: number;
    afterCovered: number;
    afterRequired: number;
    beforeCoveragePercentage: number | null;
    afterCoveragePercentage: number | null;
  }>;
  introducedConflicts: RosterConflict[];
  resolvedConflicts: RosterConflict[];
}

function parseUtcDate(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ServiceError(`Invalid date format for ${field}.`, {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { [field]: "Use YYYY-MM-DD format." },
    });
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || rosterDateString(date) !== value) {
    throw new ServiceError(`Invalid calendar date for ${field}.`, {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { [field]: "Enter a valid calendar date." },
    });
  }
  return date;
}

function cloneInputs(inputs: RosterEngineInput[]): RosterEngineInput[] {
  return inputs.map((input) => ({
    ...input,
    scope: { ...input.scope },
    rules: input.rules.map((r) => ({
      ...r,
      effectiveFrom: new Date(r.effectiveFrom),
      effectiveTo: r.effectiveTo ? new Date(r.effectiveTo) : null,
      workStartTime: new Date(r.workStartTime),
      workEndTime: new Date(r.workEndTime),
      operatingDays: r.operatingDays.map((d) => ({
        ...d,
        workStartTimeOverride: d.workStartTimeOverride ? new Date(d.workStartTimeOverride) : null,
        workEndTimeOverride: d.workEndTimeOverride ? new Date(d.workEndTimeOverride) : null,
      })),
    })),
    assignments: input.assignments.map((a) => ({
      ...a,
      effectiveFrom: new Date(a.effectiveFrom),
      effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
      employee: { ...a.employee },
    })),
    holidays: input.holidays.map((h) => ({ ...h, date: new Date(h.date) })),
    leaves: input.leaves.map((l) => ({
      ...l,
      startDate: new Date(l.startDate),
      endDate: new Date(l.endDate),
      compOff: l.compOff ? { ...l.compOff } : null,
    })),
    weeklyOffPatterns: input.weeklyOffPatterns.map((w) => ({
      ...w,
      effectiveFrom: new Date(w.effectiveFrom),
      effectiveTo: w.effectiveTo ? new Date(w.effectiveTo) : null,
      offDays: w.offDays.map((d) => ({ ...d })),
    })),
    existingEntries: input.existingEntries.map((e) => ({
      ...e,
      shiftDate: new Date(e.shiftDate),
      shiftStart: new Date(e.shiftStart),
      shiftEnd: new Date(e.shiftEnd),
    })),
  }));
}

export function computeAvailabilityImpact(params: {
  baseInputs: RosterEngineInput[];
  savedRosters: Array<{
    brandProcessId: string;
    rosterId: string;
    title: string | null;
    status: RosterStatus;
    entries: Array<RosterEntryDraft & { id: string }>;
  }>;
  change: AvailabilityImpactChange;
  employeeCatalog?: RosterEmployee[];
}): AvailabilityImpactResult {
  const { baseInputs, savedRosters, change, employeeCatalog = [] } = params;
  if (baseInputs.length === 0) {
    throw new ServiceError("No active Brand–Process configurations exist to analyze.", {
      statusCode: 409,
      code: "NO_ACTIVE_ROSTER_SCOPES",
    });
  }
  const { year, month } = baseInputs[0]!;
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));

  const baselineInputs = cloneInputs(baseInputs);
  const modifiedInputs = cloneInputs(baseInputs);

  const findEmployee = (empId: string): RosterEmployee | undefined => {
    for (const inp of modifiedInputs) {
      const hit = inp.assignments.find((a) => a.employeeId === empId)?.employee;
      if (hit) return hit;
    }
    return employeeCatalog.find((e) => e.id === empId);
  };

  let changeSummary = "";
  let targetEmployeeId: string | null = null;

  if (change.type === "EMPLOYEE_UNAVAILABLE") {
    const emp = findEmployee(change.employeeId);
    if (!emp) {
      throw new ServiceError("Selected employee was not found.", { statusCode: 404, code: "EMPLOYEE_NOT_FOUND" });
    }
    targetEmployeeId = emp.id;
    if (change.startDate && change.endDate) {
      const startDate = parseUtcDate(change.startDate, "startDate");
      const endDate = parseUtcDate(change.endDate, "endDate");
      if (endDate < startDate) {
        throw new ServiceError("End date must be on or after start date.", { statusCode: 400, code: "VALIDATION_ERROR" });
      }
      for (const inp of modifiedInputs) {
        if (inp.assignments.some((a) => a.employeeId === emp.id)) {
          inp.leaves.push({
            id: `impact-unavail-${emp.id}`,
            employeeId: emp.id,
            leaveType: LeaveType.OTHER,
            status: RequestStatus.APPROVED,
            startDate,
            endDate,
            isHalfDay: false,
            compOff: null,
          });
        }
      }
      changeSummary = `${emp.name} (${emp.employeeCode}) unavailable from ${change.startDate} to ${change.endDate}`;
    } else {
      for (const inp of modifiedInputs) {
        for (const a of inp.assignments) {
          if (a.employeeId === emp.id) a.employee.isActive = false;
        }
      }
      changeSummary = `${emp.name} (${emp.employeeCode}) unavailable for entire month`;
    }
  } else if (change.type === "EMPLOYEE_LEAVE") {
    const emp = findEmployee(change.employeeId);
    if (!emp) {
      throw new ServiceError("Selected employee was not found.", { statusCode: 404, code: "EMPLOYEE_NOT_FOUND" });
    }
    targetEmployeeId = emp.id;
    const startDate = parseUtcDate(change.startDate, "startDate");
    const endDate = parseUtcDate(change.endDate, "endDate");
    if (endDate < startDate) {
      throw new ServiceError("End date must be on or after start date.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    const isHalfDay = Boolean(change.isHalfDay);
    if (isHalfDay && rosterDateString(startDate) !== rosterDateString(endDate)) {
      throw new ServiceError("Half-day leave must start and end on the same date.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    for (const inp of modifiedInputs) {
      if (inp.assignments.some((a) => a.employeeId === emp.id)) {
        inp.leaves.push({
          id: `impact-leave-${emp.id}`,
          employeeId: emp.id,
          leaveType: change.leaveType ?? LeaveType.CASUAL,
          status: RequestStatus.APPROVED,
          startDate,
          endDate,
          isHalfDay,
          compOff: null,
        });
      }
    }
    changeSummary = `${emp.name} (${emp.employeeCode}) takes ${isHalfDay ? "half-day " : ""}${(change.leaveType ?? LeaveType.CASUAL).toLowerCase()} leave (${change.startDate} → ${change.endDate})`;
  } else if (change.type === "WEEKLY_OFF_CHANGE") {
    const emp = findEmployee(change.employeeId);
    if (!emp) {
      throw new ServiceError("Selected employee was not found.", { statusCode: 404, code: "EMPLOYEE_NOT_FOUND" });
    }
    if (!change.daysOfWeek.length) {
      throw new ServiceError("Select at least one weekly-off weekday.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    targetEmployeeId = emp.id;
    for (const inp of modifiedInputs) {
      if (inp.assignments.some((a) => a.employeeId === emp.id)) {
        inp.weeklyOffPatterns = [
          {
            id: `impact-wo-${emp.id}`,
            employeeId: emp.id,
            patternName: "Simulated Weekly Off Change",
            patternType: "FIXED",
            cycleWeeks: 1,
            effectiveFrom: monthStart,
            effectiveTo: monthEnd,
            isActive: true,
            offDays: change.daysOfWeek.map((dayOfWeek) => ({
              weekNumberInCycle: 1,
              dayOfWeek,
              isFullDay: true,
            })),
          },
        ];
      }
    }
    changeSummary = `${emp.name} (${emp.employeeCode}) weekly off updated to ${change.daysOfWeek.join(", ")}`;
  } else if (change.type === "HOLIDAY_ADDED") {
    const date = parseUtcDate(change.date, "date");
    const holidayRecord = {
      id: `impact-hol-${change.date}`,
      name: change.name.trim() || "Added Holiday",
      date,
      scope: change.scope,
      brandId: change.scope === HolidayScope.BRAND ? (change.brandId ?? null) : null,
      brandProcessId: change.scope === HolidayScope.BRAND_PROCESS ? (change.brandProcessId ?? null) : null,
      isMandatoryOff: change.isMandatoryOff ?? true,
    };
    for (const inp of modifiedInputs) {
      const applies =
        holidayRecord.scope === HolidayScope.COMPANY_WIDE ||
        (holidayRecord.scope === HolidayScope.BRAND && holidayRecord.brandId === inp.scope.brandId) ||
        (holidayRecord.scope === HolidayScope.BRAND_PROCESS && holidayRecord.brandProcessId === inp.scope.id);
      if (applies) {
        inp.holidays.push(holidayRecord);
      }
    }
    changeSummary = `Added holiday "${holidayRecord.name}" on ${change.date} (${holidayRecord.scope.replaceAll("_", " ")})`;
  }

  // 1. Check saved rosters directly to pinpoint existing scheduled shifts that become invalid
  const savedMap = new Map(savedRosters.map((r) => [r.brandProcessId, r]));
  const modInputMap = new Map(modifiedInputs.map((i) => [i.scope.id, i]));
  const baseInputMap = new Map(baselineInputs.map((i) => [i.scope.id, i]));

  const affectedSavedShifts: AffectedSavedShiftItem[] = [];
  const savedBrokenCountByScope = new Map<string, number>();

  for (const [scopeId, saved] of savedMap.entries()) {
    const baseInp = baseInputMap.get(scopeId);
    const modInp = modInputMap.get(scopeId);
    if (!baseInp || !modInp) continue;

    const scheduled = saved.entries.filter((e) => e.entryStatus === RosterEntryStatus.SCHEDULED);
    if (scheduled.length === 0) continue;

    const baseAnalysis = analyzeRosterEntries(baseInp, saved.entries);
    const modAnalysis = analyzeRosterEntries(modInp, saved.entries);
    const baseConflictKeys = new Set(baseAnalysis.conflicts.map((c) => c.key));
    const newlyBrokenConflicts = modAnalysis.conflicts.filter(
      (c) => c.severity === "CRITICAL" && !baseConflictKeys.has(c.key),
    );

    for (const entry of scheduled) {
      const dateStr = rosterDateString(entry.shiftDate);
      const matchingConflict = newlyBrokenConflicts.find(
        (c) =>
          (c.date === dateStr || c.date === null) &&
          (c.employeeId === entry.employeeId || c.type === "HOLIDAY_CONFLICT"),
      );
      if (matchingConflict) {
        savedBrokenCountByScope.set(scopeId, (savedBrokenCountByScope.get(scopeId) ?? 0) + 1);
        affectedSavedShifts.push({
          entryId: entry.id,
          rosterId: saved.rosterId,
          rosterTitle: saved.title ?? `${modInp.scope.brandName} — ${modInp.scope.processName}`,
          rosterStatus: saved.status,
          brandProcessId: scopeId,
          brandName: modInp.scope.brandName,
          processName: modInp.scope.processName,
          employeeId: entry.employeeId,
          employeeName: entry.employeeNameSnapshot || entry.employeeId,
          shiftDate: dateStr,
          shiftStart: entry.shiftStart.toISOString(),
          shiftEnd: entry.shiftEnd.toISOString(),
          impactReason: matchingConflict.message,
        });
      }
    }
  }

  // 2. Run before/after engine simulation across all scopes
  const baselineResult = generateOrganizationMonthlyRoster(baselineInputs);
  const afterResult = generateOrganizationMonthlyRoster(modifiedInputs);

  const baseScopeMap = new Map(baselineResult.scopes.map((s) => [s.scope.id, s]));
  const afterScopeMap = new Map(afterResult.scopes.map((s) => [s.scope.id, s]));

  const affectedBrandsMap = new Map<string, string>();
  const affectedProcessesMap = new Map<string, string>();
  const affectedEmployeesMap = new Map<string, { employeeName: string; reason: string }>();

  const scopeImpacts = modifiedInputs.map((inp) => {
    const b = baseScopeMap.get(inp.scope.id)!;
    const a = afterScopeMap.get(inp.scope.id)!;
    const savedBrokenShifts = savedBrokenCountByScope.get(inp.scope.id) ?? 0;
    const changed =
      savedBrokenShifts > 0 ||
      b.analysis.coveredSlots !== a.analysis.coveredSlots ||
      b.analysis.requiredSlots !== a.analysis.requiredSlots;

    if (changed) {
      affectedBrandsMap.set(inp.scope.brandId, inp.scope.brandName);
      affectedProcessesMap.set(inp.scope.processId, inp.scope.processName);
    }

    return {
      brandProcessId: inp.scope.id,
      brandName: inp.scope.brandName,
      processName: inp.scope.processName,
      savedBrokenShifts,
      beforeCovered: b.analysis.coveredSlots,
      beforeRequired: b.analysis.requiredSlots,
      afterCovered: a.analysis.coveredSlots,
      afterRequired: a.analysis.requiredSlots,
      beforeCoveragePercentage: b.analysis.coveragePercentage,
      afterCoveragePercentage: a.analysis.coveragePercentage,
    };
  });

  if (targetEmployeeId) {
    const emp = findEmployee(targetEmployeeId);
    if (emp) {
      affectedEmployeesMap.set(emp.id, {
        employeeName: `${emp.name} (${emp.employeeCode})`,
        reason: "Primary subject of availability change",
      });
    }
  }

  // Collect coverage gaps introduced or worsened + ranked backup suggestions
  const coverageGaps: CoverageGapWithBackups[] = [];
  for (const afterScope of afterResult.scopes) {
    const beforeScope = baseScopeMap.get(afterScope.scope.id)!;
    const modInput = modInputMap.get(afterScope.scope.id)!;
    const otherScopeEntries = afterResult.scopes
      .filter((s) => s.scope.id !== afterScope.scope.id)
      .flatMap((s) =>
        s.entries
          .filter((e) => e.entryStatus === RosterEntryStatus.SCHEDULED)
          .map((e) => ({
            id: `after:${s.scope.id}:${e.employeeId}:${rosterDateString(e.shiftDate)}`,
            rosterId: `after:${s.scope.id}`,
            employeeId: e.employeeId,
            brandProcessId: e.brandProcessId,
            shiftDate: e.shiftDate,
            shiftStart: e.shiftStart,
            shiftEnd: e.shiftEnd,
            entryStatus: e.entryStatus,
            rosterStatus: "DRAFT",
            allocationPercentage: null,
          })),
      );
    const inputForBackups: RosterEngineInput = {
      ...modInput,
      existingEntries: [...modInput.existingEntries, ...otherScopeEntries],
    };

    for (const afterDay of afterScope.analysis.days) {
      if (!afterDay.operating) continue;
      const beforeDay = beforeScope.analysis.days.find((d) => d.date === afterDay.date);
      const beforeSched = beforeDay?.scheduledStaff ?? 0;
      const shortfall = Math.max(0, afterDay.requiredStaff - afterDay.scheduledStaff);
      const worsened = shortfall > 0 && (afterDay.scheduledStaff < beforeSched || savedBrokenCountByScope.has(afterScope.scope.id));
      if (!worsened) continue;

      const suggestions = rankBackupCandidates({
        input: inputForBackups,
        dateString: afterDay.date,
        currentEntries: afterScope.entries,
        excludeEmployeeId: targetEmployeeId,
      });

      for (const candidate of suggestions.candidates.filter((c) => c.eligible)) {
        if (!affectedEmployeesMap.has(candidate.employeeId)) {
          affectedEmployeesMap.set(candidate.employeeId, {
            employeeName: `${candidate.employeeName} (${candidate.employeeCode})`,
            reason: `Eligible backup candidate for ${afterScope.scope.brandName} — ${afterScope.scope.processName}`,
          });
        }
      }

      coverageGaps.push({
        brandProcessId: afterScope.scope.id,
        brandName: afterScope.scope.brandName,
        processName: afterScope.scope.processName,
        date: afterDay.date,
        requiredStaff: afterDay.requiredStaff,
        beforeScheduled: beforeSched,
        afterScheduled: afterDay.scheduledStaff,
        shortfall,
        backupSuggestions: suggestions.candidates,
      });
    }
  }

  const baseConflictKeys = new Set(baselineResult.analysis.conflicts.map((c) => c.key));
  const afterConflictKeys = new Set(afterResult.analysis.conflicts.map((c) => c.key));
  const introducedConflicts = afterResult.analysis.conflicts.filter((c) => !baseConflictKeys.has(c.key));
  const resolvedConflicts = baselineResult.analysis.conflicts.filter((c) => !afterConflictKeys.has(c.key));

  const baseCrit = baselineResult.analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;
  const afterCrit = afterResult.analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;

  return {
    year,
    month,
    changeSummary,
    readOnlyNotice:
      "Read-only impact analysis: live drafts, published rosters, assignments, and Working Rules were not modified.",
    affectedBrands: [...affectedBrandsMap.entries()].map(([brandId, brandName]) => ({
      brandId,
      brandName,
    })),
    affectedProcesses: [...affectedProcessesMap.entries()].map(([processId, processName]) => ({
      processId,
      processName,
    })),
    affectedEmployees: [...affectedEmployeesMap.entries()].map(([employeeId, info]) => ({
      employeeId,
      employeeName: info.employeeName,
      reason: info.reason,
    })),
    affectedSavedShifts,
    coverageGaps,
    before: {
      requiredSlots: baselineResult.analysis.requiredSlots,
      coveredSlots: baselineResult.analysis.coveredSlots,
      uncoveredSlots: Math.max(0, baselineResult.analysis.requiredSlots - baselineResult.analysis.coveredSlots),
      coveragePercentage: baselineResult.analysis.coveragePercentage,
      coverageLabel: formatCoveragePercentage(baselineResult.analysis.coveragePercentage),
      criticalConflicts: baseCrit,
    },
    after: {
      requiredSlots: afterResult.analysis.requiredSlots,
      coveredSlots: afterResult.analysis.coveredSlots,
      uncoveredSlots: Math.max(0, afterResult.analysis.requiredSlots - afterResult.analysis.coveredSlots),
      coveragePercentage: afterResult.analysis.coveragePercentage,
      coverageLabel: formatCoveragePercentage(afterResult.analysis.coveragePercentage),
      criticalConflicts: afterCrit,
    },
    scopeImpacts: scopeImpacts.filter(
      (s) => s.savedBrokenShifts > 0 || s.beforeCovered !== s.afterCovered || s.beforeRequired !== s.afterRequired,
    ),
    introducedConflicts,
    resolvedConflicts,
  };
}

export async function analyzeAvailabilityImpact(raw: unknown): Promise<AvailabilityImpactResult> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ServiceError("Impact analysis payload must be an object.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  }
  const body = raw as Record<string, unknown>;
  const yearParam = body.year !== undefined ? Number(body.year) : null;
  const monthParam = body.month !== undefined ? Number(body.month) : null;
  const rawChange = body.change as Record<string, unknown> | undefined;
  if (!rawChange || typeof rawChange !== "object") {
    throw new ServiceError("Change definition is required.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  }

  let change: AvailabilityImpactChange;
  const type = rawChange.type;
  if (type === "EMPLOYEE_UNAVAILABLE") {
    const employeeId = typeof rawChange.employeeId === "string" ? rawChange.employeeId.trim() : "";
    if (!employeeId) throw new ServiceError("Select an employee.", { statusCode: 400, code: "VALIDATION_ERROR" });
    change = {
      type,
      employeeId,
      startDate: typeof rawChange.startDate === "string" && rawChange.startDate.trim() ? rawChange.startDate.trim() : undefined,
      endDate: typeof rawChange.endDate === "string" && rawChange.endDate.trim() ? rawChange.endDate.trim() : undefined,
    };
  } else if (type === "EMPLOYEE_LEAVE") {
    const employeeId = typeof rawChange.employeeId === "string" ? rawChange.employeeId.trim() : "";
    const startDate = typeof rawChange.startDate === "string" ? rawChange.startDate.trim() : "";
    const endDate = typeof rawChange.endDate === "string" ? rawChange.endDate.trim() : "";
    if (!employeeId || !startDate || !endDate) {
      throw new ServiceError("Employee, start date, and end date are required.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    const leaveType =
      typeof rawChange.leaveType === "string" && Object.values(LeaveType).includes(rawChange.leaveType as LeaveType)
        ? (rawChange.leaveType as LeaveType)
        : LeaveType.CASUAL;
    change = { type, employeeId, startDate, endDate, leaveType, isHalfDay: Boolean(rawChange.isHalfDay) };
  } else if (type === "WEEKLY_OFF_CHANGE") {
    const employeeId = typeof rawChange.employeeId === "string" ? rawChange.employeeId.trim() : "";
    const daysOfWeek = Array.isArray(rawChange.daysOfWeek)
      ? rawChange.daysOfWeek.filter((d): d is DayOfWeek => Object.values(DayOfWeek).includes(d as DayOfWeek))
      : [];
    if (!employeeId || daysOfWeek.length === 0) {
      throw new ServiceError("Select an employee and at least one weekly-off day.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    change = { type, employeeId, daysOfWeek };
  } else if (type === "HOLIDAY_ADDED") {
    const name = typeof rawChange.name === "string" ? rawChange.name.trim() : "";
    const date = typeof rawChange.date === "string" ? rawChange.date.trim() : "";
    const scope = typeof rawChange.scope === "string" && Object.values(HolidayScope).includes(rawChange.scope as HolidayScope)
      ? (rawChange.scope as HolidayScope)
      : HolidayScope.COMPANY_WIDE;
    if (!name || !date) {
      throw new ServiceError("Holiday name and date are required.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    change = {
      type,
      name,
      date,
      scope,
      brandId: typeof rawChange.brandId === "string" ? rawChange.brandId.trim() || undefined : undefined,
      brandProcessId: typeof rawChange.brandProcessId === "string" ? rawChange.brandProcessId.trim() || undefined : undefined,
      isMandatoryOff: rawChange.isMandatoryOff !== false,
    };
  } else {
    throw new ServiceError("Unsupported change type for impact analysis.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  }

  const { year, month } = await resolvePeriodOrLatest(yearParam, monthParam);
  const loaded = await loadOrganizationEngineInputs(year, month);
  const savedRosters = loaded.scopes
    .filter((s) => s.roster !== null)
    .map((s) => ({
      brandProcessId: s.engineInput.scope.id,
      rosterId: s.roster!.id,
      title: s.roster!.title,
      status: s.roster!.status,
      entries: s.roster!.entries,
    }));

  return computeAvailabilityImpact({
    baseInputs: loaded.scopes.map((s) => s.engineInput),
    savedRosters,
    change,
    employeeCatalog: loaded.employees.map((e) => ({
      id: e.id,
      employeeCode: e.employeeCode,
      name: e.name,
      isActive: e.isActive,
      joiningDate: e.joiningDate,
      exitDate: e.exitDate,
      weeklyCapacityHours: e.weeklyCapacityHours,
      podId: e.podId,
      podName: e.podName,
    })),
  });
}

export async function getBackupSuggestionsForRoster(
  rosterId: string,
  params: { shiftDate: string; excludeEmployeeId?: string | null },
): Promise<BackupSuggestionReport> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.shiftDate)) {
    throw new ServiceError("Provide shiftDate in YYYY-MM-DD format.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: { shiftDate: "Use YYYY-MM-DD format." },
    });
  }
  const prisma = getPrismaClient();
  const roster = await prisma.roster.findUnique({
    where: { id: rosterId },
    include: {
      entries: {
        include: {
          employee: { select: { name: true } },
          brand: { select: { name: true } },
          process: { select: { name: true } },
        },
      },
    },
  });
  if (!roster) {
    throw new ServiceError("Roster was not found.", { statusCode: 404, code: "NOT_FOUND" });
  }
  const scopeId = roster.scopeBrandProcessId ?? [...new Set(
    roster.entries.map((e) => e.brandProcessId).filter((v): v is string => Boolean(v)),
  )][0];
  if (!scopeId) {
    throw new ServiceError("Roster has no saved Brand–Process scope.", {
      statusCode: 409,
      code: "LEGACY_ROSTER_SCOPE_MISSING",
    });
  }

  const input = await loadRosterEngineInput(prisma, roster.year, roster.month, scopeId, rosterId);
  const currentEntries: RosterEntryDraft[] = roster.entries.map((e) => ({
    employeeId: e.employeeId,
    brandId: e.brandId,
    processId: e.processId,
    brandProcessId: e.brandProcessId ?? scopeId,
    assignmentId: e.assignmentId ?? "",
    shiftDate: e.shiftDate,
    shiftStart: e.shiftStart,
    shiftEnd: e.shiftEnd,
    entryStatus: e.entryStatus,
    isOverride: e.isOverride,
    notes: e.notes,
    employeeNameSnapshot: e.employeeNameSnapshot ?? e.employee.name,
    brandNameSnapshot: e.brandNameSnapshot ?? e.brand.name,
    processNameSnapshot: e.processNameSnapshot ?? e.process.name,
  }));

  // Find cross-brand peers assigned to the same process (excluding current scope)
  const peerAssignments = await prisma.employeeAssignment.findMany({
    where: {
      status: AssignmentStatus.ACTIVE,
      brandProcessId: { not: scopeId },
      brandProcess: { processId: input.scope.processId, isActive: true },
      employee: { isActive: true },
    },
    include: {
      employee: { include: { pod: { select: { id: true, name: true } } } },
      brandProcess: {
        include: {
          brand: { select: { name: true } },
          process: { select: { name: true } },
        },
      },
    },
  });
  const peerMap = new Map<string, { employee: RosterEmployee; otherScopeLabels: string[] }>();
  for (const pa of peerAssignments) {
    const existing = peerMap.get(pa.employeeId);
    const label = `${pa.brandProcess.brand.name} — ${pa.brandProcess.process.name} (${pa.allocationPercentage}%)`;
    if (existing) {
      if (!existing.otherScopeLabels.includes(label)) existing.otherScopeLabels.push(label);
    } else {
      peerMap.set(pa.employeeId, {
        employee: {
          id: pa.employee.id,
          employeeCode: pa.employee.employeeCode,
          name: pa.employee.name,
          isActive: pa.employee.isActive,
          joiningDate: pa.employee.joiningDate,
          exitDate: pa.employee.exitDate,
          weeklyCapacityHours: Number(pa.employee.weeklyCapacityHours),
          podId: pa.employee.podId,
          podName: pa.employee.pod?.name ?? null,
        },
        otherScopeLabels: [label],
      });
    }
  }

  return rankBackupCandidates({
    input,
    dateString: params.shiftDate,
    currentEntries,
    excludeEmployeeId: params.excludeEmployeeId ?? null,
    crossProcessPeers: [...peerMap.values()],
  });
}
