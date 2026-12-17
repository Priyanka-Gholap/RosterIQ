import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import {
  AssignmentRole,
  AssignmentStatus,
  DayOfWeek,
  EmploymentType,
  LeaveType,
  RequestStatus,
  RosterChangeType,
  RosterEntryStatus,
  RosterStatus,
  StaffingMode,
} from "@/generated/prisma/client";
import { rankBackupCandidates } from "@/lib/backup-suggestions";
import { ServiceError } from "@/lib/errors";
import { buildReportsWorkbookBuffer, buildRosterDetailWorkbookBuffer } from "@/lib/excel";
import {
  buildBrandProcessReport,
  buildConflictReport,
  buildEmployeeWorkloadReport,
  buildMonthlyCoverageReport,
} from "@/lib/reports";
import {
  buildMonthlyOperationalSnapshot,
  type AnalyticsEmployeeSource,
  type AnalyticsPodSource,
  type AnalyticsScopeSource,
} from "@/lib/roster-analytics";
import {
  analyzeRosterEntries,
  generateMonthlyRoster,
  type RosterAssignment,
  type RosterEmployee,
  type RosterEngineInput,
  type RosterEntryDraft,
  type RosterWorkingRule,
} from "@/lib/roster-engine";
import { validateWorkingRulePayload } from "@/lib/validators/governance";
import { validateAssignmentPayload, validateEmployeePayload } from "@/lib/validators/management";
import { computeAvailabilityImpact } from "@/services/change-management.service";
import { computeRegenerationPlan, serializeRosterChangeLog } from "@/services/roster.service";

function utcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function time(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function makeEmp(
  id: string,
  code: string,
  name: string,
  weeklyCapacityHours = 40,
  isActive = true,
): RosterEmployee {
  return {
    id,
    employeeCode: code,
    name,
    isActive,
    joiningDate: utcDate("2024-01-01"),
    exitDate: null,
    weeklyCapacityHours,
    podId: "pod-test",
    podName: "Test Pod",
  };
}

function makeRule(overrides: Partial<RosterWorkingRule> = {}): RosterWorkingRule {
  return {
    id: "rule-test",
    isActive: true,
    effectiveFrom: utcDate("2027-01-01"),
    effectiveTo: null,
    workStartTime: time("09:00"),
    workEndTime: time("17:00"),
    crossesMidnight: false,
    dailyWorkingHours: 8,
    minStaffing: 1,
    maxStaffing: 3,
    operatesOnSundays: false,
    operatesOnPublicHolidays: false,
    maxConsecutiveWorkDays: 6,
    minRestHoursBetweenShift: 11,
    operatingDays: Object.values(DayOfWeek).map((dayOfWeek) => ({
      dayOfWeek,
      isOperating: dayOfWeek !== DayOfWeek.SUNDAY,
      minStaffingOverride: null,
      workStartTimeOverride: null,
      workEndTimeOverride: null,
    })),
    ...overrides,
  };
}

function makeAssignment(
  employee: RosterEmployee,
  brandProcessId: string,
  overrides: Partial<RosterAssignment> = {},
): RosterAssignment {
  return {
    id: `asgn-${brandProcessId}-${employee.id}`,
    employeeId: employee.id,
    brandProcessId,
    role: AssignmentRole.PRIMARY,
    status: AssignmentStatus.ACTIVE,
    allocationPercentage: 100,
    effectiveFrom: utcDate("2025-01-01"),
    effectiveTo: null,
    employee,
    ...overrides,
  };
}

function makeEngineInput(params: {
  id: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: StaffingMode;
  rules: RosterWorkingRule[];
  assignments: RosterAssignment[];
  leaves?: RosterEngineInput["leaves"];
  weeklyOffPatterns?: RosterEngineInput["weeklyOffPatterns"];
  holidays?: RosterEngineInput["holidays"];
}): RosterEngineInput {
  return {
    year: 2027,
    month: 2,
    scope: {
      id: params.id,
      brandId: params.brandId,
      brandName: params.brandName,
      brandIsActive: true,
      processId: params.processId,
      processName: params.processName,
      processIsActive: true,
      isActive: true,
      staffingMode: params.staffingMode,
      timezone: "UTC",
      minHeadcount: 1,
      maxHeadcount: 4,
    },
    rules: params.rules,
    assignments: params.assignments,
    holidays: params.holidays ?? [],
    leaves: params.leaves ?? [],
    weeklyOffPatterns: params.weeklyOffPatterns ?? [],
    existingEntries: [],
  };
}

test("employee, assignment, and working rule validators enforce strict integrity", () => {
  const emp = validateEmployeePayload({
    employeeCode: "emp-900",
    name: "Test Specialist",
    email: "test.spec@example.com",
    designation: "Analyst",
    employmentType: EmploymentType.FULL_TIME,
    weeklyCapacityHours: 40,
  });
  assert.equal(emp.employeeCode, "EMP-900");

  assert.throws(
    () =>
      validateEmployeePayload({
        employeeCode: "emp-900",
        name: "Bad Email",
        email: "not-an-email",
        designation: "Analyst",
      }),
    (err: unknown) => err instanceof ServiceError && err.fieldErrors?.email !== undefined,
  );

  const asgn = validateAssignmentPayload({
    employeeId: "emp-1",
    brandProcessId: "bp-1",
    role: AssignmentRole.BACKUP,
    status: AssignmentStatus.ACTIVE,
    allocationPercentage: 50,
    effectiveFrom: "2027-01-01",
  });
  assert.equal(asgn.allocationPercentage, 50);

  // Daily working hours cannot exceed shift window
  assert.throws(
    () =>
      validateWorkingRulePayload({
        brandProcessId: "bp-1",
        effectiveFrom: "2027-01-01",
        workStartTime: "09:00",
        workEndTime: "15:00",
        crossesMidnight: false,
        dailyWorkingHours: 8,
        minStaffing: 1,
        operatesOnSundays: false,
        operatesOnPublicHolidays: false,
        operatingDays: Object.values(DayOfWeek).map((dayOfWeek) => ({
          dayOfWeek,
          isOperating: dayOfWeek !== DayOfWeek.SUNDAY,
        })),
      }),
    (err: unknown) =>
      err instanceof ServiceError && err.fieldErrors?.dailyWorkingHours !== undefined,
  );
});

test("fairness balances undesirable weekend/overnight shifts across eligible employees", () => {
  const emp1 = makeEmp("e1", "E1", "Alice Fairness");
  const emp2 = makeEmp("e2", "E2", "Bob Fairness");
  const emp3 = makeEmp("e3", "E3", "Carol Fairness");

  // 7-day operation in Feb 2027 (includes 4 Saturdays and 4 Sundays = 8 weekend days)
  const rule = makeRule({
    operatesOnSundays: true,
    minStaffing: 1,
    operatingDays: Object.values(DayOfWeek).map((dayOfWeek) => ({
      dayOfWeek,
      isOperating: true,
      minStaffingOverride: null,
      workStartTimeOverride: null,
      workEndTimeOverride: null,
    })),
  });

  const input = makeEngineInput({
    id: "bp-fair",
    brandId: "b1",
    brandName: "Fair Brand",
    processId: "p1",
    processName: "Support",
    staffingMode: StaffingMode.SHARED,
    rules: [rule],
    assignments: [
      makeAssignment(emp1, "bp-fair"),
      makeAssignment(emp2, "bp-fair"),
      makeAssignment(emp3, "bp-fair"),
    ],
  });

  const result = generateMonthlyRoster(input);
  assert.ok(result.analysis.fairness);
  assert.equal(result.analysis.fairness.scheduledEmployees, 3);
  // Weekend shifts (8 total) must be spread fairly (spread <= 1: e.g. 3, 3, 2)
  assert.equal(result.analysis.fairness.undesirableSpread <= 1, true);
  assert.equal(result.analysis.fairness.shiftSpread <= 2, true);
});

test("backup employee suggestions rank eligible candidates and explain unavailable ones", () => {
  const primary = makeEmp("e-pri", "E-PRI", "Primary OnLeave");
  const backup = makeEmp("e-bak", "E-BAK", "Ready Backup");
  const overloaded = makeEmp("e-ovr", "E-OVR", "Overloaded Peer", 8);
  const offEmp = makeEmp("e-off", "E-OFF", "Weekly Off Peer");

  const input = makeEngineInput({
    id: "bp-sup",
    brandId: "b1",
    brandName: "Acme Brand",
    processId: "p1",
    processName: "Customer Support",
    staffingMode: StaffingMode.SHARED,
    rules: [makeRule()],
    assignments: [
      makeAssignment(primary, "bp-sup", { role: AssignmentRole.PRIMARY }),
      makeAssignment(backup, "bp-sup", { role: AssignmentRole.BACKUP, allocationPercentage: 100 }),
      makeAssignment(overloaded, "bp-sup", { role: AssignmentRole.SECONDARY }),
      makeAssignment(offEmp, "bp-sup", { role: AssignmentRole.SECONDARY }),
    ],
    leaves: [
      {
        id: "l1",
        employeeId: primary.id,
        leaveType: LeaveType.SICK,
        status: RequestStatus.APPROVED,
        startDate: utcDate("2027-02-03"),
        endDate: utcDate("2027-02-03"),
        isHalfDay: false,
        compOff: null,
      },
    ],
    weeklyOffPatterns: [
      {
        id: "wo-off",
        employeeId: offEmp.id,
        patternName: "Wednesday Off",
        patternType: "FIXED",
        cycleWeeks: 1,
        effectiveFrom: utcDate("2027-01-01"),
        effectiveTo: null,
        isActive: true,
        offDays: [{ weekNumberInCycle: 1, dayOfWeek: DayOfWeek.WEDNESDAY, isFullDay: true }],
      },
    ],
    // overloaded already worked 8h in the same week
    holidays: [],
  });
  input.existingEntries.push({
    id: "ext-1",
    rosterId: "other-roster",
    employeeId: overloaded.id,
    brandProcessId: "bp-other",
    shiftDate: utcDate("2027-02-02"),
    shiftStart: new Date("2027-02-02T09:00:00.000Z"),
    shiftEnd: new Date("2027-02-02T17:00:00.000Z"),
    entryStatus: RosterEntryStatus.SCHEDULED,
    rosterStatus: RosterStatus.DRAFT,
    allocationPercentage: 100,
    workingHours: 8,
    minRestHoursBetweenShift: 11,
  });

  const report = rankBackupCandidates({
    input,
    dateString: "2027-02-03", // Wednesday
    currentEntries: [],
    excludeEmployeeId: primary.id,
  });

  assert.equal(report.eligibleCount, 1);
  assert.equal(report.unavailableCount, 2);
  assert.equal(report.candidates[0]!.employeeId, backup.id);
  assert.equal(report.candidates[0]!.rank, 1);
  assert.equal(report.candidates[0]!.eligible, true);

  const ovrResult = report.candidates.find((c) => c.employeeId === overloaded.id)!;
  assert.equal(ovrResult.eligible, false);
  assert.match(ovrResult.blockingReasons.join(" "), /capacity/i);

  const offResult = report.candidates.find((c) => c.employeeId === offEmp.id)!;
  assert.equal(offResult.eligible, false);
  assert.match(offResult.blockingReasons.join(" "), /weekly off/i);
});

test("availability impact analysis identifies affected brands, processes, saved shifts, and backups", () => {
  const maya = makeEmp("e-maya", "E-MAYA", "Maya CrossBrand");
  const backup = makeEmp("e-bak", "E-BAK", "Backup Specialist");

  const input1 = makeEngineInput({
    id: "bp-1",
    brandId: "b1",
    brandName: "Meridian Banking",
    processId: "p1",
    processName: "Customer Support",
    staffingMode: StaffingMode.SHARED,
    rules: [makeRule()],
    assignments: [
      makeAssignment(maya, "bp-1", { allocationPercentage: 50 }),
      makeAssignment(backup, "bp-1", { role: AssignmentRole.BACKUP, allocationPercentage: 100 }),
    ],
  });
  const input2 = makeEngineInput({
    id: "bp-2",
    brandId: "b2",
    brandName: "Vertex Commerce",
    processId: "p2",
    processName: "Reporting",
    staffingMode: StaffingMode.DEDICATED,
    rules: [makeRule()],
    assignments: [makeAssignment(maya, "bp-2", { allocationPercentage: 50 })],
  });

  const savedShift: RosterEntryDraft & { id: string } = {
    id: "saved-1",
    employeeId: maya.id,
    brandId: "b2",
    processId: "p2",
    brandProcessId: "bp-2",
    assignmentId: "asgn-bp-2-e-maya",
    shiftDate: utcDate("2027-02-04"),
    shiftStart: new Date("2027-02-04T09:00:00.000Z"),
    shiftEnd: new Date("2027-02-04T17:00:00.000Z"),
    entryStatus: RosterEntryStatus.SCHEDULED,
    isOverride: false,
    notes: null,
    employeeNameSnapshot: maya.name,
    brandNameSnapshot: "Vertex Commerce",
    processNameSnapshot: "Reporting",
  };

  const impact = computeAvailabilityImpact({
    baseInputs: [input1, input2],
    savedRosters: [
      {
        brandProcessId: "bp-2",
        rosterId: "roster-bp-2",
        title: "Vertex Reporting",
        status: RosterStatus.DRAFT,
        entries: [savedShift],
      },
    ],
    change: {
      type: "EMPLOYEE_LEAVE",
      employeeId: maya.id,
      startDate: "2027-02-04",
      endDate: "2027-02-05",
      leaveType: LeaveType.SICK,
    },
  });

  assert.equal(impact.affectedSavedShifts.length, 1);
  assert.equal(impact.affectedSavedShifts[0]!.employeeId, maya.id);
  assert.ok(impact.affectedBrands.some((b) => b.brandName === "Vertex Commerce"));
  assert.ok(impact.affectedProcesses.some((p) => p.processName === "Reporting"));
  assert.ok(impact.coverageGaps.some((g) => g.brandProcessId === "bp-2" && g.date === "2027-02-04"));
  assert.ok(impact.after.coveredSlots <= impact.before.coveredSlots);
});

test("controlled regeneration previews exact diffs and preserves unaffected & manual override shifts", () => {
  const emp1 = makeEmp("e1", "E1", "Asha One");
  const emp2 = makeEmp("e2", "E2", "Bala Two");
  const input = makeEngineInput({
    id: "bp-regen",
    brandId: "b1",
    brandName: "Regen Brand",
    processId: "p1",
    processName: "Support",
    staffingMode: StaffingMode.SHARED,
    rules: [makeRule()],
    assignments: [makeAssignment(emp1, "bp-regen"), makeAssignment(emp2, "bp-regen")],
  });

  const initial = generateMonthlyRoster(input);
  const existingEntries = initial.entries.map((e, i) => ({
    ...e,
    id: `entry-${i}`,
    // Mark the first shift as a manual override
    isOverride: i === 0,
  }));

  // Now emp1 takes leave on the 2nd scheduled date (not the 1st manual override)
  const secondScheduled = existingEntries.find(
    (e, idx) => idx > 0 && e.entryStatus === RosterEntryStatus.SCHEDULED,
  )!;
  const updatedInput: RosterEngineInput = {
    ...input,
    leaves: [
      {
        id: "leave-regen",
        employeeId: secondScheduled.employeeId,
        leaveType: LeaveType.CASUAL,
        status: RequestStatus.APPROVED,
        startDate: secondScheduled.shiftDate,
        endDate: secondScheduled.shiftDate,
        isHalfDay: false,
        compOff: null,
      },
    ],
  };

  const plan = computeRegenerationPlan({
    rosterId: "roster-regen",
    title: "Regen Test",
    currentStatus: RosterStatus.DRAFT,
    input: updatedInput,
    existingEntries,
    preserveManualOverrides: true,
  });

  assert.ok(plan.preview.hasManualOverrides);
  assert.equal(plan.preview.summary.manualOverridesPreserved, 1);
  assert.ok(plan.preview.summary.preservedCount > 0);
  assert.ok(plan.preview.removedEntries.some((r) => r.employeeId === secondScheduled.employeeId));
  assert.ok(plan.preview.addedEntries.length > 0);
});

test("audit log serialization preserves actor, field, before/after diff, reason, and timestamp", () => {
  const log = serializeRosterChangeLog({
    id: "log-1",
    rosterEntryId: "entry-1",
    changeType: RosterChangeType.ENTRY_UPDATED,
    fieldChanged: "employeeId",
    previousValue: { employeeId: "e1", employeeName: "Alice", shiftDate: "2027-02-03" },
    updatedValue: { employeeId: "e2", employeeName: "Bob", shiftDate: "2027-02-03" },
    reason: "Reassigned due to sick leave",
    actorId: "lead-1",
    actorName: "Aarav Mehta (EMP-001)",
    changedAt: new Date("2027-02-01T10:00:00.000Z"),
  });

  assert.equal(log.actorId, "lead-1");
  assert.equal(log.actorName, "Aarav Mehta (EMP-001)");
  assert.equal(log.reason, "Reassigned due to sick leave");
  assert.equal(log.changedAt, "2027-02-01T10:00:00.000Z");
});

test("Excel (.xlsx) export matches visible report totals and produces valid multi-sheet workbooks", async () => {
  const emp = makeEmp("e1", "EMP-01", "Priya Nair");
  const rule = makeRule();
  const input = makeEngineInput({
    id: "bp-xl",
    brandId: "b1",
    brandName: "Aether Retail",
    processId: "p1",
    processName: "Customer Support",
    staffingMode: StaffingMode.DEDICATED,
    rules: [rule],
    assignments: [makeAssignment(emp, "bp-xl")],
  });
  const gen = generateMonthlyRoster(input);

  const pods: AnalyticsPodSource[] = [
    {
      id: "pod-test",
      code: "POD-T",
      name: "Test Pod",
      description: null,
      isActive: true,
      lead: { id: emp.id, employeeCode: emp.employeeCode, name: emp.name },
    },
  ];
  const employees: AnalyticsEmployeeSource[] = [
    {
      id: emp.id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      email: "priya@example.com",
      designation: "Specialist",
      employmentType: EmploymentType.FULL_TIME,
      isActive: true,
      joiningDate: utcDate("2024-01-01"),
      exitDate: null,
      timezone: "UTC",
      weeklyCapacityHours: 40,
      podId: "pod-test",
      podName: "Test Pod",
      podCode: "POD-T",
    },
  ];
  const scopes: AnalyticsScopeSource[] = [
    {
      engineInput: input,
      brandCode: "B1",
      brandDescription: null,
      processCode: "P1",
      processDescription: null,
      roster: {
        id: "roster-xl",
        version: 1,
        status: RosterStatus.UNDER_REVIEW,
        title: "Aether Retail — Customer Support",
        entries: gen.entries.map((e, i) => ({ ...e, id: `xl-${i}` })),
      },
    },
  ];

  const snapshot = buildMonthlyOperationalSnapshot({
    year: 2027,
    month: 2,
    scopes,
    pods,
    employees,
    allHolidays: [],
    allLeaves: [],
    allWeeklyOffPatterns: [],
  });

  const cov = buildMonthlyCoverageReport(snapshot);
  const work = buildEmployeeWorkloadReport(snapshot);
  const conf = buildConflictReport(snapshot);
  const bp = buildBrandProcessReport(snapshot);
  assert.equal(cov.rows.length, 1);
  assert.equal(work.length, 1);
  assert.equal(bp.length, 1);
  assert.equal(conf.summary.rawTotal, snapshot.totals.totalConflicts);

  const buf = await buildReportsWorkbookBuffer(snapshot, {}, "all");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);

  assert.deepEqual(
    wb.worksheets.map((w) => w.name),
    ["Executive Summary", "Monthly Coverage", "Employee Workload", "Conflicts", "Brand & Process"],
  );

  const covSheet = wb.getWorksheet("Monthly Coverage")!;
  // Header + 1 data row + 1 TOTAL row = 3 rows
  assert.equal(covSheet.rowCount, 3);
  const totalRow = covSheet.getRow(3);
  assert.equal(totalRow.getCell(1).value, "TOTAL");
  assert.equal(totalRow.getCell(6).value, cov.totals.requiredShifts);
  assert.equal(totalRow.getCell(8).value, cov.totals.coveredShifts);
  assert.equal(totalRow.getCell(10).value, cov.totals.coverageLabel);

  // Also test roster detail workbook export
  const detailBuf = await buildRosterDetailWorkbookBuffer({
    id: "roster-xl",
    month: 2,
    year: 2027,
    version: 1,
    title: "Aether Retail — Customer Support",
    status: RosterStatus.UNDER_REVIEW,
    scopeBrandProcessId: "bp-xl",
    scope: {
      id: "bp-xl",
      brandId: "b1",
      brandName: "Aether Retail",
      processId: "p1",
      processName: "Customer Support",
      staffingMode: "DEDICATED",
      timezone: "UTC",
      minHeadcount: 1,
      maxHeadcount: 4,
    },
    notes: null,
    approvedBy: null,
    approvedAt: null,
    publishedBy: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    publishedAt: null,
    entries: gen.entries.map((e, idx) => ({
      id: `e-${idx}`,
      employeeId: e.employeeId,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      podName: "Test Pod",
      brandId: e.brandId,
      brandName: e.brandNameSnapshot,
      processId: e.processId,
      processName: e.processNameSnapshot,
      brandProcessId: e.brandProcessId,
      assignmentId: e.assignmentId,
      assignmentRole: AssignmentRole.PRIMARY,
      shiftDate: e.shiftDate.toISOString().slice(0, 10),
      shiftStart: e.shiftStart.toISOString(),
      shiftEnd: e.shiftEnd.toISOString(),
      entryStatus: e.entryStatus,
      isOverride: e.isOverride,
      notes: e.notes,
    })),
    analysis: analyzeRosterEntries(input, gen.entries),
    employees: [{ id: emp.id, employeeCode: emp.employeeCode, name: emp.name, podId: "pod-test", podName: "Test Pod" }],
    availableReviewers: [],
    changeLogs: [],
  });
  const detailWb = new ExcelJS.Workbook();
  await detailWb.xlsx.load(detailBuf as unknown as ArrayBuffer);
  assert.deepEqual(
    detailWb.worksheets.map((w) => w.name),
    ["Schedule", "Daily Coverage", "Conflicts", "Audit History"],
  );
});
