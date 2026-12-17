import { AssignmentRole, RosterEntryStatus } from "@/generated/prisma/client";
import {
  evaluateCandidateForShift,
  rosterDateString,
  type CandidateShiftEvaluation,
  type RosterEmployee,
  type RosterEngineInput,
  type RosterEntryDraft,
} from "@/lib/roster-engine";

export interface BackupCandidateSuggestion {
  rank: number | null;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  podName: string | null;
  eligible: boolean;
  requiresAssignment: boolean;
  score: number;
  assignmentRole: AssignmentRole | null;
  allocationPercentage: number;
  weeklyCapacityHours: number;
  weeklyHoursUsed: number;
  remainingWeeklyHours: number;
  scopeWeeklyHoursUsed: number;
  scopeWeeklyMaxHours: number;
  remainingScopeHours: number;
  shiftHours: number;
  consecutiveWorkDaysIfAssigned: number;
  maxConsecutiveWorkDays: number;
  reasons: string[];
  blockingReasons: string[];
  warnings: string[];
  summary: string;
}

export interface BackupSuggestionReport {
  brandProcessId: string;
  brandName: string;
  processName: string;
  shiftDate: string;
  excludedEmployeeId: string | null;
  eligibleCount: number;
  unavailableCount: number;
  candidates: BackupCandidateSuggestion[];
  crossProcessUnassigned: BackupCandidateSuggestion[];
}

function scoreCandidate(evalResult: CandidateShiftEvaluation, monthlyShiftCount: number): number {
  if (!evalResult.eligible) return 0;

  let score = 50;
  // Backup & Secondary roles exist specifically to cover gaps, while Primary is also valid.
  if (evalResult.assignmentRole === AssignmentRole.BACKUP) score += 20;
  else if (evalResult.assignmentRole === AssignmentRole.SECONDARY) score += 15;
  else if (evalResult.assignmentRole === AssignmentRole.PRIMARY) score += 10;

  const capacityRatio = evalResult.weeklyCapacityHours > 0
    ? evalResult.remainingWeeklyHours / evalResult.weeklyCapacityHours
    : 0;
  score += Math.round(capacityRatio * 20);

  // Prefer employees with fewer shifts in the month so workload remains fair.
  score += Math.max(0, 10 - Math.min(10, Math.floor(monthlyShiftCount / 2)));

  if (evalResult.warnings.length > 0) score -= 5;
  return Math.max(1, Math.min(100, score));
}

export function rankBackupCandidates(params: {
  input: RosterEngineInput;
  dateString: string;
  currentEntries: RosterEntryDraft[];
  excludeEmployeeId?: string | null;
  shiftStart?: Date;
  shiftEnd?: Date;
  crossProcessPeers?: Array<{
    employee: RosterEmployee;
    otherScopeLabels: string[];
  }>;
}): BackupSuggestionReport {
  const {
    input,
    dateString,
    currentEntries,
    excludeEmployeeId = null,
    shiftStart,
    shiftEnd,
    crossProcessPeers = [],
  } = params;

  const uniqueAssignedIds = [...new Set(input.assignments.map((a) => a.employeeId))];
  const evaluations: Array<{
    evalResult: CandidateShiftEvaluation;
    score: number;
    monthlyShifts: number;
  }> = [];

  for (const empId of uniqueAssignedIds) {
    if (excludeEmployeeId && empId === excludeEmployeeId) continue;

    const evalResult = evaluateCandidateForShift(
      input,
      empId,
      dateString,
      currentEntries,
      shiftStart && shiftEnd ? { shiftStart, shiftEnd } : undefined,
    );
    if (!evalResult) continue;

    const monthlyShifts =
      currentEntries.filter(
        (e) => e.employeeId === empId && e.entryStatus === RosterEntryStatus.SCHEDULED,
      ).length +
      input.existingEntries.filter(
        (e) => e.employeeId === empId && e.entryStatus === RosterEntryStatus.SCHEDULED,
      ).length;

    const score = scoreCandidate(evalResult, monthlyShifts);
    evaluations.push({ evalResult, score, monthlyShifts });
  }

  evaluations.sort((a, b) => {
    if (a.evalResult.eligible !== b.evalResult.eligible) {
      return a.evalResult.eligible ? -1 : 1;
    }
    if (a.evalResult.eligible && b.evalResult.eligible) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.evalResult.remainingWeeklyHours !== a.evalResult.remainingWeeklyHours) {
        return b.evalResult.remainingWeeklyHours - a.evalResult.remainingWeeklyHours;
      }
      if (a.monthlyShifts !== b.monthlyShifts) {
        return a.monthlyShifts - b.monthlyShifts;
      }
    } else {
      if (a.evalResult.blockingReasons.length !== b.evalResult.blockingReasons.length) {
        return a.evalResult.blockingReasons.length - b.evalResult.blockingReasons.length;
      }
    }
    return a.evalResult.employee.name.localeCompare(b.evalResult.employee.name);
  });

  let nextRank = 1;
  const candidates: BackupCandidateSuggestion[] = evaluations.map(({ evalResult, score }) => {
    const rank = evalResult.eligible ? nextRank++ : null;
    const summary = evalResult.eligible
      ? `Eligible (${evalResult.assignmentRole ?? "Assigned"} · ${evalResult.remainingWeeklyHours}h weekly headroom): ${evalResult.reasons.join(" ")}`
      : `Unavailable: ${evalResult.blockingReasons.join(" ")}`;

    return {
      rank,
      employeeId: evalResult.employee.id,
      employeeCode: evalResult.employee.employeeCode,
      employeeName: evalResult.employee.name,
      podName: evalResult.employee.podName,
      eligible: evalResult.eligible,
      requiresAssignment: false,
      score,
      assignmentRole: evalResult.assignmentRole,
      allocationPercentage: evalResult.allocationPercentage,
      weeklyCapacityHours: evalResult.weeklyCapacityHours,
      weeklyHoursUsed: evalResult.weeklyHoursUsed,
      remainingWeeklyHours: evalResult.remainingWeeklyHours,
      scopeWeeklyHoursUsed: evalResult.scopeWeeklyHoursUsed,
      scopeWeeklyMaxHours: evalResult.scopeWeeklyMaxHours,
      remainingScopeHours: evalResult.remainingScopeHours,
      shiftHours: evalResult.shiftHours,
      consecutiveWorkDaysIfAssigned: evalResult.consecutiveWorkDaysIfAssigned,
      maxConsecutiveWorkDays: evalResult.maxConsecutiveWorkDays,
      reasons: evalResult.reasons,
      blockingReasons: evalResult.blockingReasons,
      warnings: evalResult.warnings,
      summary,
    };
  });

  const assignedSet = new Set(uniqueAssignedIds);
  const crossProcessUnassigned: BackupCandidateSuggestion[] = crossProcessPeers
    .filter((peer) => peer.employee.isActive && !assignedSet.has(peer.employee.id))
    .map((peer) => {
      const sameDayBusy = input.existingEntries.some(
        (e) =>
          e.employeeId === peer.employee.id &&
          e.entryStatus === RosterEntryStatus.SCHEDULED &&
          rosterDateString(e.shiftDate) === dateString,
      );
      return {
        rank: null,
        employeeId: peer.employee.id,
        employeeCode: peer.employee.employeeCode,
        employeeName: peer.employee.name,
        podName: peer.employee.podName,
        eligible: false,
        requiresAssignment: true,
        score: 0,
        assignmentRole: null,
        allocationPercentage: 0,
        weeklyCapacityHours: peer.employee.weeklyCapacityHours,
        weeklyHoursUsed: 0,
        remainingWeeklyHours: peer.employee.weeklyCapacityHours,
        scopeWeeklyHoursUsed: 0,
        scopeWeeklyMaxHours: 0,
        remainingScopeHours: 0,
        shiftHours: 0,
        consecutiveWorkDaysIfAssigned: 0,
        maxConsecutiveWorkDays: 6,
        reasons: [
          `Works in ${input.scope.processName} for: ${peer.otherScopeLabels.join(", ")}.`,
        ],
        blockingReasons: [
          "No active Employee Assignment for this Brand–Process.",
          ...(sameDayBusy ? ["Already scheduled in another Brand–Process on this date."] : []),
        ],
        warnings: [],
        summary: `Cross-brand ${input.scope.processName} specialist (requires assignment to ${input.scope.brandName} — ${input.scope.processName}).`,
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  return {
    brandProcessId: input.scope.id,
    brandName: input.scope.brandName,
    processName: input.scope.processName,
    shiftDate: dateString,
    excludedEmployeeId: excludeEmployeeId,
    eligibleCount: candidates.filter((c) => c.eligible).length,
    unavailableCount: candidates.filter((c) => !c.eligible).length,
    candidates,
    crossProcessUnassigned,
  };
}
