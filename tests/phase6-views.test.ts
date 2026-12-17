import assert from "node:assert/strict";
import test from "node:test";
import {
  AssignmentRole,
  AssignmentStatus,
  DayOfWeek,
  EmploymentType,
  HolidayScope,
  LeaveType,
  RequestStatus,
  RosterStatus,
  StaffingMode,
} from "@/generated/prisma/client";
import {
  formatCoveragePercentage,
  generateOrganizationMonthlyRoster,
  type RosterEngineInput,
  type RosterWorkingRule,
} from "@/lib/roster-engine";
import {
  buildMonthlyOperationalSnapshot,
  type AnalyticsEmployeeSource,
  type AnalyticsPodSource,
  type AnalyticsScopeSource,
} from "@/lib/roster-analytics";
import {
  brandProcessReportToCsv,
  buildBrandProcessReport,
  buildConflictReport,
  buildEmployeeWorkloadReport,
  buildMonthlyCoverageReport,
  conflictReportToCsv,
  coverageReportToCsv,
  filterConflicts,
  filterGroupedConflicts,
  workloadReportToCsv,
} from "@/lib/reports";
import { buildCsv } from "@/lib/csv";
import { simulateWhatIfScenario } from "@/services/simulator.service";

function utcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function time(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function makeWeekdaysRule(id: string, minStaffing = 1): RosterWorkingRule {
  return {
    id,
    isActive: true,
    effectiveFrom: utcDate("2027-01-01"),
    effectiveTo: null,
    workStartTime: time("09:00"),
    workEndTime: time("17:00"),
    crossesMidnight: false,
    dailyWorkingHours: 8,
    minStaffing,
    maxStaffing: null,
    operatesOnSundays: false,
    operatesOnPublicHolidays: false,
    maxConsecutiveWorkDays: 6,
    minRestHoursBetweenShift: 11,
    operatingDays: Object.values(DayOfWeek).map((dayOfWeek) => ({
      dayOfWeek,
      isOperating: dayOfWeek !== DayOfWeek.SATURDAY && dayOfWeek !== DayOfWeek.SUNDAY,
      minStaffingOverride: null,
      workStartTimeOverride: null,
      workEndTimeOverride: null,
    })),
  };
}

function createSyntheticFixture() {
  const pods: AnalyticsPodSource[] = [
    {
      id: "pod-1",
      code: "POD-NC",
      name: "North Commerce Pod",
      description: "Commerce pod",
      isActive: true,
      lead: { id: "emp-1", employeeCode: "EMP-001", name: "Priya Nair" },
    },
    {
      id: "pod-2",
      code: "POD-FC",
      name: "Financial Pod",
      description: "Finance pod",
      isActive: true,
      lead: { id: "emp-2", employeeCode: "EMP-002", name: "Maya Chen" },
    },
  ];

  const employees: AnalyticsEmployeeSource[] = [
    {
      id: "emp-1",
      employeeCode: "EMP-001",
      name: "Priya Nair",
      email: "priya@example.com",
      designation: "Senior Ops",
      employmentType: EmploymentType.FULL_TIME,
      isActive: true,
      joiningDate: utcDate("2024-01-01"),
      exitDate: null,
      timezone: "UTC",
      weeklyCapacityHours: 40,
      podId: "pod-1",
      podName: "North Commerce Pod",
      podCode: "POD-NC",
    },
    {
      id: "emp-2",
      employeeCode: "EMP-002",
      name: "Maya Chen",
      email: "maya@example.com",
      designation: "Cross-Brand Specialist",
      employmentType: EmploymentType.FULL_TIME,
      isActive: true,
      joiningDate: utcDate("2024-01-01"),
      exitDate: null,
      timezone: "UTC",
      weeklyCapacityHours: 40,
      podId: "pod-2",
      podName: "Financial Pod",
      podCode: "POD-FC",
    },
  ];

  const holidays = [
    {
      id: "hol-1",
      name: "New Year Day",
      date: utcDate("2027-01-01"),
      scope: HolidayScope.COMPANY_WIDE,
      brandId: null,
      brandProcessId: null,
      isMandatoryOff: true,
    },
  ];

  const leaves = [
    {
      id: "leave-1",
      employeeId: "emp-2",
      leaveType: LeaveType.CASUAL,
      status: RequestStatus.APPROVED,
      startDate: utcDate("2027-01-04"),
      endDate: utcDate("2027-01-04"),
      isHalfDay: false,
      compOff: null,
    },
  ];

  const weeklyOffPatterns = [
    {
      id: "wop-1",
      employeeId: "emp-1",
      patternName: "Sat/Sun Off",
      patternType: "FIXED",
      cycleWeeks: 1,
      effectiveFrom: utcDate("2026-01-01"),
      effectiveTo: null,
      isActive: true,
      offDays: [
        { weekNumberInCycle: 1, dayOfWeek: DayOfWeek.SATURDAY, isFullDay: true },
        { weekNumberInCycle: 1, dayOfWeek: DayOfWeek.SUNDAY, isFullDay: true },
      ],
    },
  ];

  const makeEngineInput = (opts: {
    id: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    staffingMode: StaffingMode;
    rules: RosterWorkingRule[];
    assignments: RosterEngineInput["assignments"];
  }): RosterEngineInput => ({
    year: 2027,
    month: 1,
    scope: {
      id: opts.id,
      brandId: opts.brandId,
      brandName: opts.brandName,
      brandIsActive: true,
      processId: opts.processId,
      processName: opts.processName,
      processIsActive: true,
      isActive: true,
      staffingMode: opts.staffingMode,
      timezone: "UTC",
      minHeadcount: 1,
      maxHeadcount: 2,
    },
    rules: opts.rules,
    assignments: opts.assignments,
    holidays,
    leaves: leaves.filter((l) => opts.assignments.some((a) => a.employeeId === l.employeeId)),
    weeklyOffPatterns: weeklyOffPatterns.filter((w) =>
      opts.assignments.some((a) => a.employeeId === w.employeeId),
    ),
    existingEntries: [],
  });

  // Scope 1: Aether Support (Priya 100%)
  const bp1 = makeEngineInput({
    id: "bp-1",
    brandId: "brand-a",
    brandName: "Aether Retail",
    processId: "proc-cs",
    processName: "Customer Support",
    staffingMode: StaffingMode.DEDICATED,
    rules: [makeWeekdaysRule("rule-1", 1)],
    assignments: [
      {
        id: "asgn-1",
        employeeId: "emp-1",
        brandProcessId: "bp-1",
        role: AssignmentRole.PRIMARY,
        status: AssignmentStatus.ACTIVE,
        allocationPercentage: 100,
        effectiveFrom: utcDate("2025-01-01"),
        effectiveTo: null,
        employee: {
          id: "emp-1",
          employeeCode: "EMP-001",
          name: "Priya Nair",
          isActive: true,
          joiningDate: utcDate("2024-01-01"),
          exitDate: null,
          weeklyCapacityHours: 40,
          podId: "pod-1",
          podName: "North Commerce Pod",
        },
      },
    ],
  });

  // Scope 2: Meridian Support (Maya 50%) — cross-brand employee
  const bp2 = makeEngineInput({
    id: "bp-2",
    brandId: "brand-b",
    brandName: "Meridian Banking",
    processId: "proc-cs",
    processName: "Customer Support",
    staffingMode: StaffingMode.SHARED,
    rules: [makeWeekdaysRule("rule-2", 1)],
    assignments: [
      {
        id: "asgn-2",
        employeeId: "emp-2",
        brandProcessId: "bp-2",
        role: AssignmentRole.PRIMARY,
        status: AssignmentStatus.ACTIVE,
        allocationPercentage: 50,
        effectiveFrom: utcDate("2025-01-01"),
        effectiveTo: null,
        employee: {
          id: "emp-2",
          employeeCode: "EMP-002",
          name: "Maya Chen",
          isActive: true,
          joiningDate: utcDate("2024-01-01"),
          exitDate: null,
          weeklyCapacityHours: 40,
          podId: "pod-2",
          podName: "Financial Pod",
        },
      },
    ],
  });

  // Scope 3: Vertex Reporting (Maya 50%) — cross-brand, MISSING WORKING RULE
  const bp3 = makeEngineInput({
    id: "bp-3",
    brandId: "brand-c",
    brandName: "Vertex Commerce",
    processId: "proc-rp",
    processName: "Reporting",
    staffingMode: StaffingMode.SHARED,
    rules: [],
    assignments: [
      {
        id: "asgn-3",
        employeeId: "emp-2",
        brandProcessId: "bp-3",
        role: AssignmentRole.PRIMARY,
        status: AssignmentStatus.ACTIVE,
        allocationPercentage: 50,
        effectiveFrom: utcDate("2025-01-01"),
        effectiveTo: null,
        employee: {
          id: "emp-2",
          employeeCode: "EMP-002",
          name: "Maya Chen",
          isActive: true,
          joiningDate: utcDate("2024-01-01"),
          exitDate: null,
          weeklyCapacityHours: 40,
          podId: "pod-2",
          podName: "Financial Pod",
        },
      },
    ],
  });

  const baseInputs = [bp1, bp2, bp3];
  const generated = generateOrganizationMonthlyRoster(baseInputs);

  const scopes: AnalyticsScopeSource[] = baseInputs.map((engineInput, index) => {
    const gen = generated.scopes.find((s) => s.scope.id === engineInput.scope.id)!;
    return {
      engineInput,
      brandCode: `B-${index + 1}`,
      brandDescription: null,
      processCode: `P-${index + 1}`,
      processDescription: null,
      roster: {
        id: `roster-${index + 1}`,
        version: index + 1,
        status: index === 0 ? RosterStatus.UNDER_REVIEW : RosterStatus.DRAFT,
        title: `${engineInput.scope.brandName} — ${engineInput.scope.processName}`,
        entries: gen.entries.map((entry, entryIdx) => ({
          ...entry,
          id: `entry-${index + 1}-${entryIdx + 1}`,
        })),
      },
    };
  });

  const snapshot = buildMonthlyOperationalSnapshot({
    year: 2027,
    month: 1,
    scopes,
    pods,
    employees,
    allHolidays: holidays,
    allLeaves: leaves,
    allWeeklyOffPatterns: weeklyOffPatterns,
  });

  return { baseInputs, employees, snapshot };
}

test("organization-wide roster summaries, zero-required-shift N/A behavior, and missing rule distinction", () => {
  const { snapshot } = createSyntheticFixture();

  assert.equal(snapshot.totals.totalScopes, 3);
  assert.equal(snapshot.totals.rosterStatusCounts.UNDER_REVIEW, 1);
  assert.equal(snapshot.totals.rosterStatusCounts.DRAFT, 2);
  assert.equal(snapshot.totals.missingRuleScopes, 1);

  // bp-1: 20 operating weekdays (Jan 1 is holiday) -> 20/20 = 100%
  const aetherScope = snapshot.scopes.find((s) => s.brandProcessId === "bp-1")!;
  assert.equal(aetherScope.requiredSlots, 20);
  assert.equal(aetherScope.coveredSlots, 20);
  assert.equal(aetherScope.coveragePercentage, 100);
  assert.equal(formatCoveragePercentage(aetherScope.coveragePercentage), "100%");

  // bp-2: Maya has 50% allocation (20h/wk = max 2 shifts/wk across 4 weeks = 8 shifts) out of 20 required = 40%
  const meridianScope = snapshot.scopes.find((s) => s.brandProcessId === "bp-2")!;
  assert.equal(meridianScope.requiredSlots, 20);
  assert.equal(meridianScope.coveredSlots, 8);
  assert.equal(meridianScope.uncoveredSlots, 12);
  assert.equal(meridianScope.coveragePercentage, 40);

  // bp-3: Missing Working Rule -> 0 required slots, coveragePercentage MUST be null ("N/A"), never 100%
  const vertexScope = snapshot.scopes.find((s) => s.brandProcessId === "bp-3")!;
  assert.equal(vertexScope.hasWorkingRule, false);
  assert.equal(vertexScope.requiredSlots, 0);
  assert.equal(vertexScope.missingRuleDays, 31);
  assert.equal(vertexScope.coveragePercentage, null);
  assert.equal(formatCoveragePercentage(vertexScope.coveragePercentage), "N/A");
  assert.ok(vertexScope.days.every((d) => d.dayStatus === "CONFIGURATION_MISSING" && !d.covered));

  // Combined organization coverage: (20 + 8) / (20 + 20) = 28 / 40 = 70%
  assert.equal(snapshot.totals.requiredSlots, 40);
  assert.equal(snapshot.totals.coveredSlots, 28);
  assert.equal(snapshot.totals.uncoveredSlots, 12);
  assert.equal(snapshot.totals.coveragePercentage, 70);
  assert.equal(snapshot.totals.coverageLabel, "70%");
});

test("pod-level, brand-level, and process-level views aggregate assignments, gaps, and conflicts accurately", () => {
  const { snapshot } = createSyntheticFixture();

  // Pod view
  const pod1 = snapshot.pods.find((p) => p.podId === "pod-1")!;
  const pod2 = snapshot.pods.find((p) => p.podId === "pod-2")!;
  assert.equal(pod1.memberCount, 1);
  assert.equal(pod1.totalScheduledShifts, 20);
  assert.equal(pod1.totalScheduledHours, 160);
  assert.equal(pod1.coverageGapsCount, 0);

  assert.equal(pod2.memberCount, 1);
  assert.equal(pod2.totalScheduledShifts, 8);
  assert.equal(pod2.coverageGapsCount, 12);
  assert.ok(pod2.criticalConflictCount > 0);
  assert.equal(pod2.affectedScopes.some((s) => s.uncoveredSlots === 12), true);

  // Brand view
  const vertexBrand = snapshot.brands.find((b) => b.brandId === "brand-c")!;
  assert.equal(vertexBrand.staffingMode, "SHARED");
  assert.equal(vertexBrand.missingRuleScopeCount, 1);
  assert.equal(vertexBrand.coveragePercentage, null);

  const meridianBrand = snapshot.brands.find((b) => b.brandId === "brand-b")!;
  assert.equal(meridianBrand.coveragePercentage, 40);
  assert.equal(meridianBrand.uncoveredSlots, 12);

  // Process view (Customer Support spans Aether Retail + Meridian Banking)
  const csProcess = snapshot.processes.find((p) => p.processId === "proc-cs")!;
  assert.equal(csProcess.brandCount, 2);
  assert.equal(csProcess.requiredSlots, 40);
  assert.equal(csProcess.coveredSlots, 28);
  assert.equal(csProcess.coveragePercentage, 70);
  assert.equal(csProcess.uncoveredOperatingDays.length, 12);
});

test("employee-level view shows cross-brand commitments, workload, leaves, holidays, and weekly offs", () => {
  const { snapshot } = createSyntheticFixture();

  const maya = snapshot.employees.find((e) => e.employeeId === "emp-2")!;
  assert.equal(maya.isMultiBrand, true);
  assert.equal(maya.assignments.length, 2);
  assert.equal(maya.totalActiveAllocationPercentage, 100);
  assert.equal(maya.totalScheduledShifts, 8);
  assert.equal(maya.totalScheduledHours, 64);
  assert.equal(maya.approvedLeaveDaysCount, 1);
  assert.equal(maya.holidayDaysCount, 1);
  const jan4 = maya.calendarDays.find((d) => d.date === "2027-01-04")!;
  assert.ok(jan4.markers.some((m) => m.type === "LEAVE"));

  const priya = snapshot.employees.find((e) => e.employeeId === "emp-1")!;
  assert.equal(priya.isMultiBrand, false);
  assert.equal(priya.totalScheduledShifts, 20);
  assert.equal(priya.totalScheduledHours, 160);
  assert.ok(priya.weeklyOffDaysCount >= 8);
});

test("conflict filtering, root-cause grouping, report calculations, dashboard consistency, and CSV export", () => {
  const { snapshot } = createSyntheticFixture();

  // Root-cause grouping collapses 31 MISSING_WORKING_RULE rows on bp-3 into 1 group
  const missingRuleRaw = filterConflicts(snapshot.conflicts, { brandId: "brand-c" });
  const missingRuleGrouped = filterGroupedConflicts(snapshot.groupedConflicts, { brandId: "brand-c" });
  assert.equal(missingRuleRaw.length, 31);
  assert.equal(missingRuleGrouped.length, 1);
  assert.equal(missingRuleGrouped[0]!.occurrences, 31);
  assert.equal(missingRuleGrouped[0]!.podNames.includes("Financial Pod"), true);

  // Reports agree with dashboard / snapshot totals
  const covReport = buildMonthlyCoverageReport(snapshot);
  assert.equal(covReport.totals.requiredShifts, snapshot.totals.requiredSlots);
  assert.equal(covReport.totals.coveredShifts, snapshot.totals.coveredSlots);
  assert.equal(covReport.totals.coveragePercentage, snapshot.totals.coveragePercentage);
  assert.equal(covReport.rows.find((r) => r.brandProcessId === "bp-3")!.coverageLabel, "N/A");

  const workloadReport = buildEmployeeWorkloadReport(snapshot);
  assert.equal(workloadReport.length, 2);
  assert.equal(workloadReport.find((r) => r.employeeId === "emp-2")!.isMultiBrand, true);

  const conflictReport = buildConflictReport(snapshot);
  assert.equal(conflictReport.summary.rawTotal, snapshot.totals.totalConflicts);
  assert.equal(conflictReport.summary.groupedTotal, snapshot.totals.groupedConflictsCount);

  const bpReport = buildBrandProcessReport(snapshot);
  assert.equal(bpReport.length, 3);

  // CSV exports produce valid headers, rows, and formula-injection protection
  const covCsv = coverageReportToCsv(covReport.rows);
  assert.match(covCsv, /^Brand,Process,Staffing Mode/);
  assert.match(covCsv, /Vertex Commerce,Reporting,SHARED,DRAFT,Missing,0,0,0,0,N\/A/);

  const workCsv = workloadReportToCsv(workloadReport);
  assert.match(workCsv, /EMP-002,Maya Chen/);

  const confCsv = conflictReportToCsv(conflictReport.rows);
  assert.match(confCsv, /MISSING_WORKING_RULE/);

  const bpCsv = brandProcessReportToCsv(bpReport);
  assert.match(bpCsv, /Aether Retail,Customer Support/);

  const safeCsv = buildCsv(["Col"], [["=CMD()"], ["a,b"]]);
  assert.match(safeCsv, /'=CMD\(\)/);
  assert.match(safeCsv, /"a,b"/);
});

test("what-if simulator evaluates all 4 scenario types non-destructively", () => {
  const { baseInputs, snapshot } = createSyntheticFixture();
  const baselineCoverageBefore = snapshot.totals.coveragePercentage;

  // 1. Employee becomes unavailable for whole month
  const unavailSim = simulateWhatIfScenario({
    baseInputs,
    scenario: { type: "EMPLOYEE_UNAVAILABLE", employeeId: "emp-1" },
  });
  assert.equal(unavailSim.baseline.coveredSlots, 28);
  assert.equal(unavailSim.simulated.coveredSlots, 8);
  assert.equal(unavailSim.deltas.coveredSlots, -20);
  assert.ok(unavailSim.introducedConflicts.length > 0);

  // 2. Employee takes leave
  const leaveSim = simulateWhatIfScenario({
    baseInputs,
    scenario: {
      type: "EMPLOYEE_LEAVE",
      employeeId: "emp-1",
      startDate: "2027-01-04",
      endDate: "2027-01-05",
      leaveType: LeaveType.SICK,
    },
  });
  assert.equal(leaveSim.deltas.coveredSlots, -2);
  assert.equal(leaveSim.simulated.coveredSlots, 26);

  // 3. Assignment change: increase Maya's Meridian Banking allocation from 50% to 100%
  const assignSim = simulateWhatIfScenario({
    baseInputs,
    scenario: {
      type: "ASSIGNMENT_CHANGE",
      employeeId: "emp-2",
      brandProcessId: "bp-2",
      mode: "ADD_OR_UPDATE",
      allocationPercentage: 100,
      role: AssignmentRole.PRIMARY,
    },
  });
  // Maya had Jan 4 approved leave -> covers 19 of 20 Meridian shifts (+11 over 8)
  assert.equal(assignSim.simulated.coveredSlots, 39);
  assert.equal(assignSim.deltas.coveredSlots, 11);
  assert.ok(assignSim.resolvedConflicts.length > 0);

  // 4. Staffing requirement change: increase Aether Retail CS minStaffing from 1 to 2
  const staffingSim = simulateWhatIfScenario({
    baseInputs,
    scenario: {
      type: "STAFFING_REQUIREMENT_CHANGE",
      brandProcessId: "bp-1",
      minStaffing: 2,
    },
  });
  assert.equal(staffingSim.deltas.requiredSlots, 20);
  assert.equal(staffingSim.simulated.requiredSlots, 60);

  // Ensure baseInputs were never mutated by any simulation
  assert.equal(baseInputs[0]!.rules[0]!.minStaffing, 1);
  assert.equal(baseInputs[1]!.assignments[0]!.allocationPercentage, 50);
  assert.equal(snapshot.totals.coveragePercentage, baselineCoverageBefore);
});

test("zero-required-shift organization summary returns null coveragePercentage and formats as N/A", () => {
  const { baseInputs } = createSyntheticFixture();
  const emptyRuleInputs = baseInputs.map((inp) => ({ ...inp, rules: [] }));
  const result = generateOrganizationMonthlyRoster(emptyRuleInputs);
  assert.equal(result.analysis.requiredSlots, 0);
  assert.equal(result.analysis.coveragePercentage, null);
  assert.equal(formatCoveragePercentage(result.analysis.coveragePercentage), "N/A");
});
