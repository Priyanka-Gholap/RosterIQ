import {
  AssignmentRole,
  AssignmentStatus,
  LeaveType,
  RequestStatus,
  RosterEntryStatus,
} from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import {
  formatCoveragePercentage,
  generateOrganizationMonthlyRoster,
  rosterDateString,
  type OrganizationRosterGenerationResult,
  type RosterConflict,
  type RosterEmployee,
  type RosterEngineInput,
} from "@/lib/roster-engine";
import { loadOrganizationEngineInputs, resolvePeriodOrLatest } from "@/services/roster-analytics.service";

export type WhatIfScenarioType =
  | "EMPLOYEE_UNAVAILABLE"
  | "EMPLOYEE_LEAVE"
  | "ASSIGNMENT_CHANGE"
  | "STAFFING_REQUIREMENT_CHANGE";

export type WhatIfScenarioInput =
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
      type: "ASSIGNMENT_CHANGE";
      employeeId: string;
      brandProcessId: string;
      mode: "ADD_OR_UPDATE" | "REMOVE";
      allocationPercentage?: number;
      role?: AssignmentRole;
    }
  | {
      type: "STAFFING_REQUIREMENT_CHANGE";
      brandProcessId: string;
      minStaffing: number;
      maxStaffing?: number | null;
      minHeadcount?: number;
    };

export interface WhatIfSimulationResult {
  year: number;
  month: number;
  scenario: WhatIfScenarioInput;
  scenarioSummary: string;
  nonDestructiveNotice: string;
  baseline: {
    requiredSlots: number;
    coveredSlots: number;
    uncoveredSlots: number;
    scheduledShifts: number;
    coveragePercentage: number | null;
    coverageLabel: string;
    criticalConflicts: number;
    warningConflicts: number;
  };
  simulated: {
    requiredSlots: number;
    coveredSlots: number;
    uncoveredSlots: number;
    scheduledShifts: number;
    coveragePercentage: number | null;
    coverageLabel: string;
    criticalConflicts: number;
    warningConflicts: number;
  };
  deltas: {
    requiredSlots: number;
    coveredSlots: number;
    scheduledShifts: number;
    criticalConflicts: number;
    warningConflicts: number;
  };
  scopeImpacts: Array<{
    brandProcessId: string;
    brandName: string;
    processName: string;
    baselineRequiredSlots: number;
    simulatedRequiredSlots: number;
    baselineCoveredSlots: number;
    simulatedCoveredSlots: number;
    baselineCoveragePercentage: number | null;
    simulatedCoveragePercentage: number | null;
    baselineCriticalConflicts: number;
    simulatedCriticalConflicts: number;
    changed: boolean;
  }>;
  employeeImpacts: Array<{
    employeeId: string;
    employeeName: string;
    baselineShifts: number;
    simulatedShifts: number;
    baselineHours: number;
    simulatedHours: number;
    deltaHours: number;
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

function cloneEngineInputs(inputs: RosterEngineInput[]): RosterEngineInput[] {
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

function summarizeEmployeeHours(result: OrganizationRosterGenerationResult): Map<
  string,
  { name: string; shifts: number; hours: number }
> {
  const map = new Map<string, { name: string; shifts: number; hours: number }>();
  for (const scopeResult of result.scopes) {
    for (const entry of scopeResult.entries) {
      if (entry.entryStatus !== RosterEntryStatus.SCHEDULED) continue;
      const hours = Math.max(
        0,
        (entry.shiftEnd.getTime() - entry.shiftStart.getTime()) / 3_600_000,
      );
      const current = map.get(entry.employeeId) ?? {
        name: entry.employeeNameSnapshot || entry.employeeId,
        shifts: 0,
        hours: 0,
      };
      current.shifts += 1;
      current.hours = Number((current.hours + hours).toFixed(2));
      map.set(entry.employeeId, current);
    }
  }
  return map;
}

export function simulateWhatIfScenario(params: {
  baseInputs: RosterEngineInput[];
  scenario: WhatIfScenarioInput;
  employeeCatalog?: RosterEmployee[];
}): WhatIfSimulationResult {
  const { baseInputs, scenario, employeeCatalog = [] } = params;
  if (baseInputs.length === 0) {
    throw new ServiceError("No active Brand–Process configurations exist to simulate.", {
      statusCode: 409,
      code: "NO_ACTIVE_ROSTER_SCOPES",
    });
  }

  const { year, month } = baseInputs[0]!;
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));

  const baselineInputs = cloneEngineInputs(baseInputs);
  const simulatedInputs = cloneEngineInputs(baseInputs);

  const findEmployee = (employeeId: string): RosterEmployee | undefined => {
    for (const inp of simulatedInputs) {
      const hit = inp.assignments.find((a) => a.employeeId === employeeId)?.employee;
      if (hit) return hit;
    }
    return employeeCatalog.find((e) => e.id === employeeId);
  };

  let scenarioSummary = "";

  if (scenario.type === "EMPLOYEE_UNAVAILABLE") {
    const emp = findEmployee(scenario.employeeId);
    if (!emp) {
      throw new ServiceError("Selected employee was not found.", {
        statusCode: 404,
        code: "EMPLOYEE_NOT_FOUND",
      });
    }
    if (scenario.startDate && scenario.endDate) {
      const startDate = parseUtcDate(scenario.startDate, "startDate");
      const endDate = parseUtcDate(scenario.endDate, "endDate");
      if (endDate < startDate) {
        throw new ServiceError("End date must be on or after start date.", {
          statusCode: 400,
          code: "VALIDATION_ERROR",
        });
      }
      for (const inp of simulatedInputs) {
        if (inp.assignments.some((a) => a.employeeId === emp.id)) {
          inp.leaves.push({
            id: `sim-unavail-${emp.id}`,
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
      scenarioSummary = `${emp.name} (${emp.employeeCode}) marked unavailable from ${scenario.startDate} to ${scenario.endDate}.`;
    } else {
      for (const inp of simulatedInputs) {
        for (const a of inp.assignments) {
          if (a.employeeId === emp.id) {
            a.employee.isActive = false;
          }
        }
      }
      scenarioSummary = `${emp.name} (${emp.employeeCode}) marked unavailable for the entire month.`;
    }
  } else if (scenario.type === "EMPLOYEE_LEAVE") {
    const emp = findEmployee(scenario.employeeId);
    if (!emp) {
      throw new ServiceError("Selected employee was not found.", {
        statusCode: 404,
        code: "EMPLOYEE_NOT_FOUND",
      });
    }
    const startDate = parseUtcDate(scenario.startDate, "startDate");
    const endDate = parseUtcDate(scenario.endDate, "endDate");
    if (endDate < startDate) {
      throw new ServiceError("End date must be on or after start date.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    const isHalfDay = Boolean(scenario.isHalfDay);
    if (isHalfDay && rosterDateString(startDate) !== rosterDateString(endDate)) {
      throw new ServiceError("Half-day leave must start and end on the same date.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    for (const inp of simulatedInputs) {
      if (inp.assignments.some((a) => a.employeeId === emp.id)) {
        inp.leaves.push({
          id: `sim-leave-${emp.id}`,
          employeeId: emp.id,
          leaveType: scenario.leaveType ?? LeaveType.CASUAL,
          status: RequestStatus.APPROVED,
          startDate,
          endDate,
          isHalfDay,
          compOff: null,
        });
      }
    }
    scenarioSummary = `${emp.name} (${emp.employeeCode}) takes ${isHalfDay ? "half-day " : ""}${(scenario.leaveType ?? LeaveType.CASUAL).toLowerCase()} leave from ${scenario.startDate} to ${scenario.endDate}.`;
  } else if (scenario.type === "ASSIGNMENT_CHANGE") {
    const targetInput = simulatedInputs.find(
      (inp) => inp.scope.id === scenario.brandProcessId,
    );
    if (!targetInput) {
      throw new ServiceError("Target Brand–Process scope was not found.", {
        statusCode: 404,
        code: "SCOPE_NOT_FOUND",
      });
    }
    const emp = findEmployee(scenario.employeeId);
    if (!emp) {
      throw new ServiceError("Selected employee was not found.", {
        statusCode: 404,
        code: "EMPLOYEE_NOT_FOUND",
      });
    }

    if (scenario.mode === "REMOVE") {
      targetInput.assignments = targetInput.assignments.filter(
        (a) => a.employeeId !== emp.id,
      );
      scenarioSummary = `Removed ${emp.name} from ${targetInput.scope.brandName} — ${targetInput.scope.processName}.`;
    } else {
      const allocation = Number(scenario.allocationPercentage ?? 50);
      if (!Number.isFinite(allocation) || allocation < 1 || allocation > 100) {
        throw new ServiceError("Allocation percentage must be between 1 and 100.", {
          statusCode: 400,
          code: "VALIDATION_ERROR",
        });
      }
      const role = scenario.role ?? AssignmentRole.PRIMARY;
      const existing = targetInput.assignments.find(
        (a) => a.employeeId === emp.id && a.status === AssignmentStatus.ACTIVE,
      );
      if (existing) {
        existing.allocationPercentage = allocation;
        existing.role = role;
      } else {
        targetInput.assignments.push({
          id: `sim-asgn-${emp.id}-${targetInput.scope.id}`,
          employeeId: emp.id,
          brandProcessId: targetInput.scope.id,
          role,
          status: AssignmentStatus.ACTIVE,
          allocationPercentage: allocation,
          effectiveFrom: monthStart,
          effectiveTo: monthEnd,
          employee: { ...emp },
        });
      }
      scenarioSummary = `Set ${emp.name}'s assignment in ${targetInput.scope.brandName} — ${targetInput.scope.processName} to ${allocation}% (${role}).`;
    }
  } else if (scenario.type === "STAFFING_REQUIREMENT_CHANGE") {
    const targetInput = simulatedInputs.find(
      (inp) => inp.scope.id === scenario.brandProcessId,
    );
    if (!targetInput) {
      throw new ServiceError("Target Brand–Process scope was not found.", {
        statusCode: 404,
        code: "SCOPE_NOT_FOUND",
      });
    }
    if (!Number.isInteger(scenario.minStaffing) || scenario.minStaffing < 1 || scenario.minStaffing > 50) {
      throw new ServiceError("Minimum staffing must be an integer between 1 and 50.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    if (scenario.maxStaffing !== undefined && scenario.maxStaffing !== null && scenario.maxStaffing < scenario.minStaffing) {
      throw new ServiceError("Maximum staffing cannot be below minimum staffing.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    if (scenario.minHeadcount !== undefined) {
      targetInput.scope.minHeadcount = scenario.minHeadcount;
    }
    for (const rule of targetInput.rules) {
      rule.minStaffing = scenario.minStaffing;
      if (scenario.maxStaffing !== undefined) {
        rule.maxStaffing = scenario.maxStaffing;
      }
      for (const day of rule.operatingDays) {
        if (day.minStaffingOverride !== null) {
          day.minStaffingOverride = scenario.minStaffing;
        }
      }
    }
    scenarioSummary = `Updated staffing requirement for ${targetInput.scope.brandName} — ${targetInput.scope.processName} to min ${scenario.minStaffing}${scenario.maxStaffing ? ` / max ${scenario.maxStaffing}` : ""}.`;
  }

  const baselineResult = generateOrganizationMonthlyRoster(baselineInputs);
  const simulatedResult = generateOrganizationMonthlyRoster(simulatedInputs);

  const baselineCrit = baselineResult.analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;
  const baselineWarn = baselineResult.analysis.conflicts.filter((c) => c.severity === "WARNING").length;
  const simulatedCrit = simulatedResult.analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;
  const simulatedWarn = simulatedResult.analysis.conflicts.filter((c) => c.severity === "WARNING").length;

  const baseScopeMap = new Map(
    baselineResult.scopes.map((s) => [s.scope.id, s]),
  );

  const scopeImpacts = simulatedResult.scopes.map((simScope) => {
    const baseScope = baseScopeMap.get(simScope.scope.id)!;
    const baseCrit = baseScope.analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;
    const simCrit = simScope.analysis.conflicts.filter((c) => c.severity === "CRITICAL").length;
    const changed =
      baseScope.analysis.requiredSlots !== simScope.analysis.requiredSlots ||
      baseScope.analysis.coveredSlots !== simScope.analysis.coveredSlots ||
      baseCrit !== simCrit;
    return {
      brandProcessId: simScope.scope.id,
      brandName: simScope.scope.brandName,
      processName: simScope.scope.processName,
      baselineRequiredSlots: baseScope.analysis.requiredSlots,
      simulatedRequiredSlots: simScope.analysis.requiredSlots,
      baselineCoveredSlots: baseScope.analysis.coveredSlots,
      simulatedCoveredSlots: simScope.analysis.coveredSlots,
      baselineCoveragePercentage: baseScope.analysis.coveragePercentage,
      simulatedCoveragePercentage: simScope.analysis.coveragePercentage,
      baselineCriticalConflicts: baseCrit,
      simulatedCriticalConflicts: simCrit,
      changed,
    };
  });

  const baseEmpHours = summarizeEmployeeHours(baselineResult);
  const simEmpHours = summarizeEmployeeHours(simulatedResult);
  const allImpactedEmpIds = new Set([...baseEmpHours.keys(), ...simEmpHours.keys()]);
  const employeeImpacts = [...allImpactedEmpIds]
    .map((empId) => {
      const b = baseEmpHours.get(empId) ?? { name: simEmpHours.get(empId)?.name ?? empId, shifts: 0, hours: 0 };
      const s = simEmpHours.get(empId) ?? { name: b.name, shifts: 0, hours: 0 };
      return {
        employeeId: empId,
        employeeName: s.name || b.name,
        baselineShifts: b.shifts,
        simulatedShifts: s.shifts,
        baselineHours: b.hours,
        simulatedHours: s.hours,
        deltaHours: Number((s.hours - b.hours).toFixed(2)),
      };
    })
    .filter((item) => item.deltaHours !== 0 || item.baselineShifts !== item.simulatedShifts)
    .sort((a, b) => Math.abs(b.deltaHours) - Math.abs(a.deltaHours));

  const baseConflictKeys = new Set(baselineResult.analysis.conflicts.map((c) => c.key));
  const simConflictKeys = new Set(simulatedResult.analysis.conflicts.map((c) => c.key));

  const introducedConflicts = simulatedResult.analysis.conflicts.filter(
    (c) => !baseConflictKeys.has(c.key),
  );
  const resolvedConflicts = baselineResult.analysis.conflicts.filter(
    (c) => !simConflictKeys.has(c.key),
  );

  return {
    year,
    month,
    scenario,
    scenarioSummary,
    nonDestructiveNotice:
      "Read-only in-memory simulation: live rosters, assignments, working rules, and database records were not modified.",
    baseline: {
      requiredSlots: baselineResult.analysis.requiredSlots,
      coveredSlots: baselineResult.analysis.coveredSlots,
      uncoveredSlots: Math.max(
        0,
        baselineResult.analysis.requiredSlots - baselineResult.analysis.coveredSlots,
      ),
      scheduledShifts: baselineResult.analysis.totalScheduledShifts,
      coveragePercentage: baselineResult.analysis.coveragePercentage,
      coverageLabel: formatCoveragePercentage(baselineResult.analysis.coveragePercentage),
      criticalConflicts: baselineCrit,
      warningConflicts: baselineWarn,
    },
    simulated: {
      requiredSlots: simulatedResult.analysis.requiredSlots,
      coveredSlots: simulatedResult.analysis.coveredSlots,
      uncoveredSlots: Math.max(
        0,
        simulatedResult.analysis.requiredSlots - simulatedResult.analysis.coveredSlots,
      ),
      scheduledShifts: simulatedResult.analysis.totalScheduledShifts,
      coveragePercentage: simulatedResult.analysis.coveragePercentage,
      coverageLabel: formatCoveragePercentage(simulatedResult.analysis.coveragePercentage),
      criticalConflicts: simulatedCrit,
      warningConflicts: simulatedWarn,
    },
    deltas: {
      requiredSlots: simulatedResult.analysis.requiredSlots - baselineResult.analysis.requiredSlots,
      coveredSlots: simulatedResult.analysis.coveredSlots - baselineResult.analysis.coveredSlots,
      scheduledShifts:
        simulatedResult.analysis.totalScheduledShifts - baselineResult.analysis.totalScheduledShifts,
      criticalConflicts: simulatedCrit - baselineCrit,
      warningConflicts: simulatedWarn - baselineWarn,
    },
    scopeImpacts,
    employeeImpacts,
    introducedConflicts,
    resolvedConflicts,
  };
}

export function validateWhatIfPayload(raw: unknown): {
  year?: number;
  month?: number;
  scenario: WhatIfScenarioInput;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ServiceError("Simulation payload must be an object.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  }
  const body = raw as Record<string, unknown>;
  const year = body.year !== undefined ? Number(body.year) : undefined;
  const month = body.month !== undefined ? Number(body.month) : undefined;
  const rawScenario = body.scenario as Record<string, unknown> | undefined;
  if (!rawScenario || typeof rawScenario !== "object") {
    throw new ServiceError("Scenario configuration is required.", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  }

  const type = rawScenario.type;
  if (type === "EMPLOYEE_UNAVAILABLE") {
    const employeeId = typeof rawScenario.employeeId === "string" ? rawScenario.employeeId.trim() : "";
    if (!employeeId) {
      throw new ServiceError("Select an employee.", { statusCode: 400, code: "VALIDATION_ERROR" });
    }
    return {
      year,
      month,
      scenario: {
        type,
        employeeId,
        startDate: typeof rawScenario.startDate === "string" && rawScenario.startDate.trim()
          ? rawScenario.startDate.trim()
          : undefined,
        endDate: typeof rawScenario.endDate === "string" && rawScenario.endDate.trim()
          ? rawScenario.endDate.trim()
          : undefined,
      },
    };
  }
  if (type === "EMPLOYEE_LEAVE") {
    const employeeId = typeof rawScenario.employeeId === "string" ? rawScenario.employeeId.trim() : "";
    const startDate = typeof rawScenario.startDate === "string" ? rawScenario.startDate.trim() : "";
    const endDate = typeof rawScenario.endDate === "string" ? rawScenario.endDate.trim() : "";
    if (!employeeId || !startDate || !endDate) {
      throw new ServiceError("Employee, start date, and end date are required.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    const leaveType =
      typeof rawScenario.leaveType === "string" &&
      Object.values(LeaveType).includes(rawScenario.leaveType as LeaveType)
        ? (rawScenario.leaveType as LeaveType)
        : LeaveType.CASUAL;
    return {
      year,
      month,
      scenario: {
        type,
        employeeId,
        startDate,
        endDate,
        leaveType,
        isHalfDay: Boolean(rawScenario.isHalfDay),
      },
    };
  }
  if (type === "ASSIGNMENT_CHANGE") {
    const employeeId = typeof rawScenario.employeeId === "string" ? rawScenario.employeeId.trim() : "";
    const brandProcessId = typeof rawScenario.brandProcessId === "string" ? rawScenario.brandProcessId.trim() : "";
    const mode = rawScenario.mode === "REMOVE" ? "REMOVE" : "ADD_OR_UPDATE";
    if (!employeeId || !brandProcessId) {
      throw new ServiceError("Employee and Brand–Process are required.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    const role =
      typeof rawScenario.role === "string" &&
      Object.values(AssignmentRole).includes(rawScenario.role as AssignmentRole)
        ? (rawScenario.role as AssignmentRole)
        : AssignmentRole.PRIMARY;
    return {
      year,
      month,
      scenario: {
        type,
        employeeId,
        brandProcessId,
        mode,
        allocationPercentage:
          rawScenario.allocationPercentage !== undefined
            ? Number(rawScenario.allocationPercentage)
            : 50,
        role,
      },
    };
  }
  if (type === "STAFFING_REQUIREMENT_CHANGE") {
    const brandProcessId = typeof rawScenario.brandProcessId === "string" ? rawScenario.brandProcessId.trim() : "";
    const minStaffing = Number(rawScenario.minStaffing);
    if (!brandProcessId || !Number.isFinite(minStaffing)) {
      throw new ServiceError("Brand–Process and minimum staffing are required.", {
        statusCode: 400,
        code: "VALIDATION_ERROR",
      });
    }
    return {
      year,
      month,
      scenario: {
        type,
        brandProcessId,
        minStaffing,
        maxStaffing:
          rawScenario.maxStaffing === null || rawScenario.maxStaffing === "" || rawScenario.maxStaffing === undefined
            ? null
            : Number(rawScenario.maxStaffing),
        minHeadcount:
          rawScenario.minHeadcount !== undefined ? Number(rawScenario.minHeadcount) : undefined,
      },
    };
  }

  throw new ServiceError("Unsupported simulation scenario type.", {
    statusCode: 400,
    code: "VALIDATION_ERROR",
  });
}

export async function runWhatIfSimulation(raw: unknown): Promise<WhatIfSimulationResult> {
  const parsed = validateWhatIfPayload(raw);
  const { year, month } = await resolvePeriodOrLatest(parsed.year, parsed.month);
  const loaded = await loadOrganizationEngineInputs(year, month);
  return simulateWhatIfScenario({
    baseInputs: loaded.scopes.map((s) => s.engineInput),
    scenario: parsed.scenario,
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
