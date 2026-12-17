import assert from "node:assert/strict";
import test from "node:test";
import {
  AssignmentRole,
  AssignmentStatus,
  DayOfWeek,
  HolidayScope,
  LeaveType,
  RequestStatus,
  RosterChangeType,
  RosterEntryStatus,
  RosterStatus,
} from "@/generated/prisma/client";
import {
  analyzeRosterEntries,
  dailyWorkingHoursForDate,
  generateOrganizationMonthlyRoster,
  generateMonthlyRoster,
  proposeRosterEntrySchedule,
  isRosterPublishable,
  localDateTimeToUtc,
  weeklyOffAppliesOnDate,
  type RosterAssignment,
  type RosterEngineInput,
  type RosterEmployee,
  type RosterHoliday,
  type RosterLeave,
  type RosterWeeklyOffPattern,
  type RosterWorkingRule,
} from "@/lib/roster-engine";
import {
  assertAnalysisPublishable,
  assertCanGenerateRoster,
  assertCanPublishRoster,
  reviewStatusForAnalysis,
} from "@/lib/roster-lifecycle";
import { ServiceError } from "@/lib/errors";
import {
  isExternalRosterEntry,
  rosterScheduleAuditValues,
  serializeRosterChangeLog,
  validateOrganizationGenerationInput,
  validateRosterGenerationInput,
  validateRosterScheduleEditInput,
} from "@/services/roster.service";

const SCOPE_ID = "bp-1";
const employee: RosterEmployee = {
  id: "employee-1",
  employeeCode: "E-001",
  name: "Asha Example",
  isActive: true,
  joiningDate: null,
  exitDate: null,
  weeklyCapacityHours: 40,
  podId: null,
  podName: null,
};

function utcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function time(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function makeAssignment(
  person: RosterEmployee = employee,
  overrides: Partial<RosterAssignment> = {},
): RosterAssignment {
  return {
    id: `assignment-${person.id}`,
    employeeId: person.id,
    brandProcessId: SCOPE_ID,
    role: AssignmentRole.PRIMARY,
    status: AssignmentStatus.ACTIVE,
    allocationPercentage: 100,
    effectiveFrom: utcDate("2027-01-01"),
    effectiveTo: null,
    employee: person,
    ...overrides,
  };
}

function makeRule(overrides: Partial<RosterWorkingRule> = {}): RosterWorkingRule {
  return {
    id: "rule-1",
    isActive: true,
    effectiveFrom: utcDate("2027-01-01"),
    effectiveTo: null,
    workStartTime: time("09:00"),
    workEndTime: time("17:00"),
    crossesMidnight: false,
    dailyWorkingHours: 8,
    minStaffing: 1,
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
    ...overrides,
  };
}

function makeInput(overrides: Partial<RosterEngineInput> = {}): RosterEngineInput {
  return {
    year: 2027,
    month: 2,
    scope: {
      id: SCOPE_ID,
      brandId: "brand-1",
      brandName: "Example Brand",
      brandIsActive: true,
      processId: "process-1",
      processName: "Example Process",
      processIsActive: true,
      isActive: true,
      staffingMode: "SHARED",
      timezone: "UTC",
      minHeadcount: 1,
      maxHeadcount: null,
    },
    rules: [makeRule()],
    assignments: [makeAssignment()],
    holidays: [],
    leaves: [],
    weeklyOffPatterns: [],
    existingEntries: [],
    ...overrides,
  };
}

function makeScopedInput(options: {
  id: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: string;
  employees: Array<{ employee: RosterEmployee; allocationPercentage: number }>;
  minHeadcount?: number;
  maxHeadcount?: number | null;
  minStaffing?: number;
}): RosterEngineInput {
  const scopeId = options.id;
  const base = makeInput();
  const rule = makeRule({ id: `rule-${scopeId}`, minStaffing: options.minStaffing ?? 1 });
  return makeInput({
    scope: {
      ...base.scope,
      id: scopeId,
      brandId: options.brandId,
      brandName: options.brandName,
      processId: options.processId,
      processName: options.processName,
      staffingMode: options.staffingMode,
      minHeadcount: options.minHeadcount ?? 1,
      maxHeadcount: options.maxHeadcount ?? null,
    },
    rules: [rule],
    assignments: options.employees.map(({ employee: person, allocationPercentage }, index) =>
      makeAssignment(person, {
        id: `assignment-${scopeId}-${person.id}-${index}`,
        brandProcessId: scopeId,
        allocationPercentage,
      }),
    ),
  });
}

function makeLeave(overrides: Partial<RosterLeave> = {}): RosterLeave {
  return {
    id: "leave-1",
    employeeId: employee.id,
    leaveType: LeaveType.CASUAL,
    status: RequestStatus.APPROVED,
    startDate: utcDate("2027-02-01"),
    endDate: utcDate("2027-02-01"),
    isHalfDay: false,
    compOff: null,
    ...overrides,
  };
}

function makeHoliday(overrides: Partial<RosterHoliday> = {}): RosterHoliday {
  return {
    id: "holiday-1",
    name: "Example Day",
    date: utcDate("2027-02-01"),
    scope: HolidayScope.BRAND_PROCESS,
    brandId: null,
    brandProcessId: SCOPE_ID,
    isMandatoryOff: true,
    ...overrides,
  };
}

test("generation is deterministic, uses daily hours, and covers configured weekdays", () => {
  const input = makeInput();
  const first = generateMonthlyRoster(input);
  const second = generateMonthlyRoster(input);
  const firstScheduled = first.entries.filter((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED);
  const secondScheduled = second.entries.filter((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED);

  assert.equal(firstScheduled.length, 20);
  assert.deepEqual(
    firstScheduled.map((entry) => [entry.employeeId, entry.shiftDate.toISOString(), entry.shiftStart.toISOString(), entry.shiftEnd.toISOString()]),
    secondScheduled.map((entry) => [entry.employeeId, entry.shiftDate.toISOString(), entry.shiftStart.toISOString(), entry.shiftEnd.toISOString()]),
  );
  assert.equal(first.analysis.coveragePercentage, 100);
  assert.equal(first.analysis.totalEmployees, 1);
  assert.equal(isRosterPublishable(first.analysis), true);
});

test("load balancing spreads required shifts deterministically across eligible employees", () => {
  const secondEmployee: RosterEmployee = {
    ...employee,
    id: "employee-2",
    employeeCode: "E-002",
    name: "Dev Example",
  };
  const generated = generateMonthlyRoster(makeInput({
    assignments: [makeAssignment(), makeAssignment(secondEmployee)],
  }));
  const scheduledPerEmployee = new Map<string, number>();
  for (const entry of generated.entries.filter((item) => item.entryStatus === RosterEntryStatus.SCHEDULED)) {
    scheduledPerEmployee.set(entry.employeeId, (scheduledPerEmployee.get(entry.employeeId) ?? 0) + 1);
  }
  assert.deepEqual([...scheduledPerEmployee.values()].sort((a, b) => a - b), [10, 10]);
  assert.equal(isRosterPublishable(generated.analysis), true);
});

test("inactive employees and inactive assignments are excluded with explicit diagnostics", () => {
  const inactiveEmployee = { ...employee, isActive: false };
  const inactiveResult = generateMonthlyRoster(makeInput({ assignments: [makeAssignment(inactiveEmployee)] }));
  assert.equal(inactiveResult.entries.some((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED), false);
  assert.ok(inactiveResult.analysis.conflicts.some((conflict) => conflict.type === "EMPLOYEE_INACTIVE"));
  assert.ok(inactiveResult.analysis.conflicts.some((conflict) => conflict.type === "STAFFING_SHORTAGE"));

  const paused = makeAssignment(employee, { status: AssignmentStatus.PAUSED });
  const pausedResult = generateMonthlyRoster(makeInput({ assignments: [paused] }));
  assert.equal(pausedResult.entries.some((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED), false);
  assert.ok(pausedResult.analysis.conflicts.some((conflict) => conflict.type === "INVALID_ASSIGNMENT"));
});

test("approved leave and weekly offs create availability markers and explain uncovered demand", () => {
  const leaveResult = generateMonthlyRoster(makeInput({ leaves: [makeLeave()] }));
  assert.ok(leaveResult.entries.some((entry) => entry.entryStatus === RosterEntryStatus.LEAVE));
  assert.ok(leaveResult.analysis.conflicts.some((conflict) => conflict.employeeId === employee.id && conflict.date === "2027-02-01"));

  const pattern: RosterWeeklyOffPattern = {
    id: "weekly-off-1",
    employeeId: employee.id,
    patternName: "Every Monday",
    patternType: "FIXED",
    cycleWeeks: 1,
    effectiveFrom: utcDate("2027-02-01"),
    effectiveTo: null,
    isActive: true,
    offDays: [{ weekNumberInCycle: 1, dayOfWeek: DayOfWeek.MONDAY, isFullDay: true }],
  };
  const offResult = generateMonthlyRoster(makeInput({ weeklyOffPatterns: [pattern] }));
  assert.ok(offResult.entries.some((entry) => entry.shiftDate.toISOString().startsWith("2027-02-01") && entry.entryStatus === RosterEntryStatus.WEEKLY_OFF));
  assert.ok(offResult.analysis.conflicts.some((conflict) => conflict.date === "2027-02-01" && conflict.type === "STAFFING_SHORTAGE"));
  assert.equal(weeklyOffAppliesOnDate(pattern, utcDate("2027-02-08")), true);
});

test("holiday scopes isolate Brand–Process calendars and mandatory closure wins", () => {
  const unrelated = makeHoliday({ brandProcessId: "another-bp" });
  const openResult = generateMonthlyRoster(makeInput({ holidays: [unrelated] }));
  assert.ok(openResult.entries.some((entry) => entry.shiftDate.toISOString().startsWith("2027-02-01") && entry.entryStatus === RosterEntryStatus.SCHEDULED));

  const closedResult = generateMonthlyRoster(makeInput({
    holidays: [makeHoliday()],
    rules: [makeRule({ operatesOnPublicHolidays: true })],
  }));
  assert.ok(closedResult.entries.some((entry) => entry.shiftDate.toISOString().startsWith("2027-02-01") && entry.entryStatus === RosterEntryStatus.HOLIDAY));
  assert.equal(closedResult.analysis.days.find((day) => day.date === "2027-02-01")?.dayStatus, "HOLIDAY");

  const brandHoliday = makeHoliday({ scope: HolidayScope.BRAND, brandProcessId: null, brandId: "brand-1" });
  const brandClosed = generateMonthlyRoster(makeInput({ holidays: [brandHoliday] }));
  assert.ok(brandClosed.entries.some((entry) => entry.shiftDate.toISOString().startsWith("2027-02-01") && entry.entryStatus === RosterEntryStatus.HOLIDAY));
  const companyHoliday = makeHoliday({ scope: HolidayScope.COMPANY_WIDE, brandProcessId: null, brandId: null });
  const companyClosed = generateMonthlyRoster(makeInput({ holidays: [companyHoliday] }));
  assert.ok(companyClosed.entries.some((entry) => entry.shiftDate.toISOString().startsWith("2027-02-01") && entry.entryStatus === RosterEntryStatus.HOLIDAY));

  const conflicting = generateMonthlyRoster(makeInput({ holidays: [
    makeHoliday(),
    makeHoliday({ id: "holiday-duplicate", isMandatoryOff: false }),
  ] }));
  assert.ok(conflicting.analysis.conflicts.some((conflict) => conflict.type === "HOLIDAY_CONFLICT"));
});

test("half-day leave is withheld conservatively and the marker explains the missing AM/PM detail", () => {
  const result = generateMonthlyRoster(makeInput({ leaves: [makeLeave({ isHalfDay: true })] }));
  const marker = result.entries.find((entry) => entry.entryStatus === RosterEntryStatus.LEAVE);
  assert.match(marker?.notes ?? "", /Half-day leave/);
  assert.ok(result.analysis.conflicts.some((conflict) => conflict.type === "STAFFING_SHORTAGE"));
});

test("Comp-Off usage must match its approved leave, used credit, employee and date range", () => {
  const invalid = makeLeave({ leaveType: LeaveType.COMP_OFF });
  const input = makeInput({ leaves: [invalid] });
  const generated = generateMonthlyRoster(input);
  assert.ok(generated.analysis.conflicts.some((conflict) => conflict.type === "COMPOFF_USAGE_INVALID"));
  const reopened = analyzeRosterEntries(input, generated.entries);
  assert.ok(reopened.conflicts.some((conflict) => conflict.type === "COMPOFF_USAGE_INVALID"));
  assert.equal(isRosterPublishable(reopened), false);

  const valid = makeLeave({
    leaveType: LeaveType.COMP_OFF,
    compOff: {
      id: "credit-1",
      employeeId: employee.id,
      status: "USED",
      availableFrom: utcDate("2027-01-01"),
      expiresAt: utcDate("2027-12-31"),
      usedDate: utcDate("2027-02-01"),
      usedLeaveRequestId: "leave-1",
    },
  });
  const validInput = makeInput({ leaves: [valid] });
  const validRoster = generateMonthlyRoster(validInput);
  assert.equal(validRoster.analysis.conflicts.some((conflict) => conflict.type === "COMPOFF_USAGE_INVALID"), false);
});

test("allocation limits and existing published overlaps block assignments", () => {
  const limitedAssignment = makeAssignment(employee, { allocationPercentage: 50 });
  const limited = generateMonthlyRoster(makeInput({ assignments: [limitedAssignment] }));
  assert.ok(limited.analysis.conflicts.some((conflict) => conflict.type === "EMPLOYEE_ALLOCATION_LIMIT"));

  const overlapping = {
    id: "published-entry-1",
    rosterId: "published-roster-1",
    employeeId: employee.id,
    brandProcessId: "bp-2",
    shiftDate: utcDate("2027-02-01"),
    shiftStart: new Date("2027-02-01T08:00:00.000Z"),
    shiftEnd: new Date("2027-02-01T12:00:00.000Z"),
    entryStatus: RosterEntryStatus.SCHEDULED,
    rosterStatus: RosterStatus.PUBLISHED,
    allocationPercentage: 50,
  };
  const withExisting = generateMonthlyRoster(makeInput({ existingEntries: [overlapping] }));
  assert.ok(withExisting.analysis.conflicts.some((conflict) => conflict.type === "PUBLISHED_ROSTER_CONFLICT"));
  assert.equal(withExisting.entries.some((entry) => entry.shiftDate.toISOString().startsWith("2027-02-01") && entry.entryStatus === RosterEntryStatus.SCHEDULED), false);

  const overnightOverlap = generateMonthlyRoster(makeInput({
    scope: { ...makeInput().scope, timezone: "UTC" },
    rules: [makeRule({ workStartTime: time("22:00"), workEndTime: time("06:00"), crossesMidnight: true })],
    existingEntries: [{
      ...overlapping,
      id: "published-overnight-entry",
      shiftDate: utcDate("2027-02-02"),
      shiftStart: new Date("2027-02-02T02:00:00.000Z"),
      shiftEnd: new Date("2027-02-02T04:00:00.000Z"),
    }],
  }));
  assert.ok(overnightOverlap.analysis.conflicts.some((conflict) => conflict.type === "PUBLISHED_ROSTER_CONFLICT"));
});

test("weekday-specific shift windows are validated and counted at their configured duration", () => {
  const rule = makeRule({
    operatingDays: makeRule().operatingDays.map((day) => day.dayOfWeek === DayOfWeek.TUESDAY
      ? {
          ...day,
          workStartTimeOverride: time("09:00"),
          workEndTimeOverride: time("15:00"),
        }
      : day),
  });
  const result = generateMonthlyRoster(makeInput({
    year: 2027,
    month: 1,
    scope: { ...makeInput().scope, timezone: "America/New_York" },
    rules: [rule],
    assignments: [makeAssignment(employee, { allocationPercentage: 50 })],
  }));

  const tuesdayShift = result.entries.find((entry) =>
    entry.shiftDate.toISOString().startsWith("2027-01-05") &&
    entry.entryStatus === RosterEntryStatus.SCHEDULED,
  );
  assert.ok(tuesdayShift, "the configured six-hour Tuesday shift should be schedulable");
  assert.equal(tuesdayShift.shiftStart.toISOString(), "2027-01-05T14:00:00.000Z");
  assert.equal(tuesdayShift.shiftEnd.toISOString(), "2027-01-05T20:00:00.000Z");
  assert.equal(
    result.analysis.conflicts.some((conflict) =>
      conflict.type === "INVALID_SHIFT_TIMING" && conflict.date === "2027-01-05"),
    false,
  );
  assert.equal(result.entries.some((entry) =>
    entry.shiftDate.toISOString().startsWith("2027-01-06") &&
    entry.entryStatus === RosterEntryStatus.SCHEDULED), false);
  assert.ok(result.analysis.conflicts.some((conflict) =>
    conflict.type === "EMPLOYEE_ALLOCATION_LIMIT" && conflict.date === "2027-01-06"));
});

test("50% allocation uses overridden daily hours without relaxing weekly limits", () => {
  const person = { ...employee, weeklyCapacityHours: 44 };
  const rule = makeRule({
    operatingDays: makeRule().operatingDays.map((day) => day.dayOfWeek === DayOfWeek.TUESDAY
      ? {
          ...day,
          workStartTimeOverride: time("09:00"),
          workEndTimeOverride: time("15:00"),
        }
      : day),
  });
  const input = makeInput({
    year: 2027,
    month: 1,
    rules: [rule],
    assignments: [makeAssignment(person, { allocationPercentage: 50 })],
  });
  const result = generateMonthlyRoster(input);
  const firstWeek = result.entries.filter((entry) =>
    ["2027-01-04", "2027-01-05", "2027-01-06"].includes(entry.shiftDate.toISOString().slice(0, 10)) &&
    entry.entryStatus === RosterEntryStatus.SCHEDULED,
  );

  assert.equal(firstWeek.length, 3);
  assert.equal(firstWeek.reduce((hours, entry) => hours + (entry.shiftEnd.getTime() - entry.shiftStart.getTime()) / 3_600_000, 0), 22);
  assert.equal(
    result.analysis.conflicts.some((conflict) =>
      ["EMPLOYEE_ALLOCATION_LIMIT", "EMPLOYEE_CAPACITY_LIMIT"].includes(conflict.type) &&
      ["2027-01-04", "2027-01-05", "2027-01-06"].includes(conflict.date ?? "")),
    false,
  );

  const overLimit = analyzeRosterEntries(input, [
    ...firstWeek,
    {
      ...firstWeek[0]!,
      shiftDate: utcDate("2027-01-07"),
      shiftStart: new Date("2027-01-07T09:00:00.000Z"),
      shiftEnd: new Date("2027-01-07T17:00:00.000Z"),
    },
  ]);
  assert.ok(overLimit.conflicts.some((conflict) => conflict.type === "EMPLOYEE_ALLOCATION_LIMIT"));
});

test("scheduled commitments in another process count toward total weekly capacity", () => {
  const externalEntries = [7, 8, 9, 10].map((day) => ({
    id: `qa-entry-${day}`,
    rosterId: "qa-roster-1",
    employeeId: employee.id,
    brandProcessId: "bp-quality-assurance",
    shiftDate: utcDate(`2027-01-${String(day).padStart(2, "0")}`),
    shiftStart: new Date(`2027-01-${String(day).padStart(2, "0")}T00:00:00.000Z`),
    shiftEnd: new Date(`2027-01-${String(day).padStart(2, "0")}T09:00:00.000Z`),
    entryStatus: RosterEntryStatus.SCHEDULED,
    rosterStatus: RosterStatus.DRAFT,
    allocationPercentage: 50,
  }));
  const result = generateMonthlyRoster(makeInput({
    year: 2027,
    month: 1,
    assignments: [makeAssignment(employee, { allocationPercentage: 50 })],
    existingEntries: externalEntries,
  }));

  assert.equal(result.entries.some((entry) =>
    entry.entryStatus === RosterEntryStatus.SCHEDULED &&
    entry.shiftDate.toISOString().startsWith("2027-01-04")), false);
  assert.ok(result.analysis.conflicts.some((conflict) =>
    conflict.type === "EMPLOYEE_CAPACITY_LIMIT" && conflict.date === "2027-01-04"));
});

test("external commitments use their Working Rule hours rather than elapsed shift window", () => {
  const person = { ...employee, weeklyCapacityHours: 16 };
  const externalEntry = {
    id: "qa-entry-1",
    rosterId: "qa-roster-1",
    employeeId: person.id,
    brandProcessId: "bp-quality-assurance",
    shiftDate: utcDate("2027-01-07"),
    shiftStart: new Date("2027-01-07T00:00:00.000Z"),
    shiftEnd: new Date("2027-01-07T12:00:00.000Z"),
    entryStatus: RosterEntryStatus.SCHEDULED,
    rosterStatus: RosterStatus.PUBLISHED,
    allocationPercentage: 50,
    workingHours: 8,
    minRestHoursBetweenShift: 11,
  };
  const result = generateMonthlyRoster(makeInput({
    year: 2027,
    month: 1,
    assignments: [makeAssignment(person, { allocationPercentage: 100 })],
    existingEntries: [externalEntry],
  }));

  assert.ok(result.entries.some((entry) =>
    entry.shiftDate.toISOString().startsWith("2027-01-04") &&
    entry.entryStatus === RosterEntryStatus.SCHEDULED), JSON.stringify(result.analysis.conflicts.filter((conflict) => conflict.date === "2027-01-04")));
  assert.equal(result.analysis.conflicts.some((conflict) =>
    conflict.type === "EMPLOYEE_CAPACITY_LIMIT" && conflict.date === "2027-01-04"), false);
});

test("a saved roster is not loaded as its own external commitment when its legacy scope is null", () => {
  const currentLegacyRoster = {
    rosterId: "current-legacy-roster",
    roster: { status: RosterStatus.DRAFT, scopeBrandProcessId: null },
  };
  const otherProcessRoster = {
    rosterId: "qa-roster-1",
    roster: { status: RosterStatus.DRAFT, scopeBrandProcessId: "bp-quality-assurance" },
  };

  assert.equal(isExternalRosterEntry(currentLegacyRoster, SCOPE_ID, "current-legacy-roster"), false);
  assert.equal(isExternalRosterEntry(otherProcessRoster, SCOPE_ID, "current-legacy-roster"), true);
});

test("roster review detects a changed Working Rule and an employee becoming unavailable", () => {
  const input = makeInput();
  const generated = generateMonthlyRoster(input);
  const scheduled = generated.entries.filter((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED);
  assert.ok(scheduled.length > 0);

  const changedRule = makeRule({ workStartTime: time("10:00"), workEndTime: time("18:00") });
  const changedRuleAnalysis = analyzeRosterEntries({ ...input, rules: [changedRule] }, scheduled);
  assert.ok(changedRuleAnalysis.conflicts.some((conflict) => conflict.type === "INVALID_SHIFT_TIMING"));

  const unavailableEmployee = { ...employee, isActive: false };
  const unavailableAnalysis = analyzeRosterEntries({
    ...input,
    assignments: [makeAssignment(unavailableEmployee)],
  }, scheduled);
  assert.ok(unavailableAnalysis.conflicts.some((conflict) => conflict.type === "EMPLOYEE_INACTIVE"));
  assert.equal(reviewStatusForAnalysis(unavailableAnalysis), RosterStatus.DRAFT);

  const firstShiftDate = scheduled[0]!.shiftDate;
  const leaveAnalysis = analyzeRosterEntries({
    ...input,
    leaves: [makeLeave({ startDate: firstShiftDate, endDate: firstShiftDate })],
  }, scheduled);
  assert.ok(leaveAnalysis.conflicts.some((conflict) => conflict.type === "APPROVED_LEAVE_CONFLICT"));
  assert.equal(reviewStatusForAnalysis(leaveAnalysis), RosterStatus.DRAFT);
});

test("weekday override hours are exposed for applying that process rule to external commitments", () => {
  const rule = makeRule({
    operatingDays: makeRule().operatingDays.map((day) => day.dayOfWeek === DayOfWeek.TUESDAY
      ? { ...day, workEndTimeOverride: time("15:00") }
      : day),
  });
  assert.equal(dailyWorkingHoursForDate(rule, utcDate("2027-01-05")), 6);
});

test("overnight windows are converted in the Brand–Process timezone and validated", () => {
  const start = localDateTimeToUtc("2027-02-01", 22 * 60, "America/New_York");
  const end = localDateTimeToUtc("2027-02-02", 6 * 60, "America/New_York");
  assert.ok(start && end);
  assert.equal((end.getTime() - start.getTime()) / 3_600_000, 8);

  const overnight = generateMonthlyRoster(makeInput({
    rules: [makeRule({ workStartTime: time("22:00"), workEndTime: time("06:00"), crossesMidnight: true })],
  }));
  const firstShift = overnight.entries.find((entry) => entry.entryStatus === RosterEntryStatus.SCHEDULED);
  assert.ok(firstShift);
  assert.ok(firstShift.shiftEnd > firstShift.shiftStart);
  assert.equal(isRosterPublishable(overnight.analysis), true);
});

test("duplicate assignments, invalid staffing limits, and invalid timezones block publication", () => {
  const duplicate = makeAssignment(employee, { id: "assignment-duplicate", role: AssignmentRole.SECONDARY });
  const duplicateResult = generateMonthlyRoster(makeInput({ assignments: [makeAssignment(), duplicate] }));
  assert.ok(duplicateResult.analysis.conflicts.some((conflict) => conflict.type === "DUPLICATE_EMPLOYEE_ASSIGNMENT"));

  const invalidLimit = generateMonthlyRoster(makeInput({ rules: [makeRule({ minStaffing: 2, maxStaffing: 1 })] }));
  assert.ok(invalidLimit.analysis.conflicts.some((conflict) => conflict.type === "MAX_STAFFING_EXCEEDED"));

  const invalidTimezone = generateMonthlyRoster(makeInput({ scope: { ...makeInput().scope, timezone: "Not/A_Timezone" } }));
  assert.ok(invalidTimezone.analysis.conflicts.some((conflict) => conflict.type === "INVALID_TIMEZONE"));
  assert.equal(isRosterPublishable(invalidTimezone.analysis), false);
});

test("draft review, duplicate generation, and publishing guards enforce the roster lifecycle", () => {
  const validAnalysis = generateMonthlyRoster(makeInput()).analysis;
  const invalidAnalysis = generateMonthlyRoster(makeInput({ leaves: [makeLeave()] })).analysis;
  assert.equal(reviewStatusForAnalysis(validAnalysis), RosterStatus.UNDER_REVIEW);
  assert.equal(reviewStatusForAnalysis(invalidAnalysis), RosterStatus.DRAFT);

  assert.throws(() => assertCanGenerateRoster({ draftExists: true, publishedVersion: null }), (error: unknown) =>
    error instanceof ServiceError && error.code === "DRAFT_ALREADY_EXISTS" && error.statusCode === 409,
  );
  assert.throws(() => assertCanGenerateRoster({ draftExists: false, publishedVersion: 3 }), (error: unknown) =>
    error instanceof ServiceError && error.code === "PUBLISHED_ROSTER_EXISTS" && error.statusCode === 409,
  );
  assert.throws(() => assertCanPublishRoster({ status: RosterStatus.DRAFT, otherPublishedVersion: null }), (error: unknown) =>
    error instanceof ServiceError && error.code === "ROSTER_NOT_REVIEW_READY",
  );
  assert.throws(() => assertAnalysisPublishable(invalidAnalysis), (error: unknown) =>
    error instanceof ServiceError && error.code === "ROSTER_HAS_CRITICAL_CONFLICTS",
  );
  assert.doesNotThrow(() => assertCanPublishRoster({ status: RosterStatus.UNDER_REVIEW, otherPublishedVersion: null }));
  assert.doesNotThrow(() => assertAnalysisPublishable(validAnalysis));
  assert.throws(() => assertCanPublishRoster({ status: RosterStatus.UNDER_REVIEW, otherPublishedVersion: 2 }), (error: unknown) =>
    error instanceof ServiceError && error.code === "ROSTER_ALREADY_PUBLISHED",
  );
});

test("generation API payload requires a valid month, year, and Brand–Process scope", () => {
  const valid = validateRosterGenerationInput({ year: 2027, month: 2, scopeBrandProcessId: SCOPE_ID });
  assert.equal(valid.year, 2027);
  assert.equal(valid.month, 2);
  assert.equal(valid.scopeBrandProcessId, SCOPE_ID);

  assert.throws(() => validateRosterGenerationInput({ year: 2027, month: 13, scopeBrandProcessId: SCOPE_ID }), (error: unknown) =>
    error instanceof ServiceError && error.statusCode === 400 && error.fieldErrors?.month !== undefined,
  );
  assert.throws(() => validateRosterGenerationInput({ year: 2027, month: 2 }), (error: unknown) =>
    error instanceof ServiceError && error.statusCode === 400 && error.fieldErrors?.scopeBrandProcessId !== undefined,
  );
});

test("organization generation coordinates multiple brands, processes, and staffing modes", () => {
  const dedicatedEmployee: RosterEmployee = { ...employee, id: "dedicated-employee", employeeCode: "D-001", name: "Dedicated Example" };
  const sharedOne: RosterEmployee = { ...employee, id: "shared-employee-1", employeeCode: "S-001", name: "Shared One" };
  const sharedTwo: RosterEmployee = { ...employee, id: "shared-employee-2", employeeCode: "S-002", name: "Shared Two" };
  const sharedThree: RosterEmployee = { ...employee, id: "shared-employee-3", employeeCode: "S-003", name: "Shared Three" };
  const inputs = [
    makeScopedInput({
      id: "dedicated-support",
      brandId: "brand-dedicated",
      brandName: "Aether Retail",
      processId: "process-support",
      processName: "Customer Support",
      staffingMode: "DEDICATED",
      employees: [{ employee: dedicatedEmployee, allocationPercentage: 100 }],
    }),
    makeScopedInput({
      id: "shared-support",
      brandId: "brand-shared",
      brandName: "Meridian Banking",
      processId: "process-support",
      processName: "Customer Support",
      staffingMode: "SHARED",
      employees: [
        { employee: sharedOne, allocationPercentage: 100 },
        { employee: sharedTwo, allocationPercentage: 100 },
      ],
      minHeadcount: 2,
      maxHeadcount: 3,
    }),
    makeScopedInput({
      id: "shared-claims",
      brandId: "brand-shared",
      brandName: "Meridian Banking",
      processId: "process-claims",
      processName: "Claims Processing",
      staffingMode: "SHARED",
      employees: [{ employee: sharedThree, allocationPercentage: 100 }],
      minHeadcount: 1,
      maxHeadcount: 2,
    }),
  ];

  const result = generateOrganizationMonthlyRoster(inputs);
  assert.equal(result.scopes.length, 3);
  assert.deepEqual(new Set(result.scopes.map((scope) => scope.scope.staffingMode)), new Set(["DEDICATED", "SHARED"]));
  assert.equal(result.analysis.coveragePercentage, 100);
  assert.equal(result.analysis.totalEmployees, 4);
  assert.equal(result.analysis.totalScheduledShifts, 60);
  assert.equal(result.analysis.days.length, 3 * 28);
  assert.equal(result.analysis.conflicts.filter((conflict) => conflict.severity === "CRITICAL").length, 0);
  assert.ok(result.analysis.days.every((day) => day.brandProcessId && day.brandName && day.processName));
});

test("organization generation accounts for shared employee capacity across processes", () => {
  const priya: RosterEmployee = { ...employee, id: "priya", employeeCode: "EMP-005", name: "Priya Example" };
  const support = makeScopedInput({
    id: "aether-support",
    brandId: "aether",
    brandName: "Aether Retail",
    processId: "support",
    processName: "Customer Support",
    staffingMode: "DEDICATED",
    employees: [{ employee: priya, allocationPercentage: 50 }],
  });
  const qa = makeScopedInput({
    id: "aether-qa",
    brandId: "aether",
    brandName: "Aether Retail",
    processId: "qa",
    processName: "Quality Assurance",
    staffingMode: "DEDICATED",
    employees: [{ employee: priya, allocationPercentage: 50 }],
  });

  const result = generateOrganizationMonthlyRoster([support, qa]);
  const entries = result.scopes.flatMap((scope) => scope.entries)
    .filter((entry) => entry.employeeId === priya.id && entry.entryStatus === RosterEntryStatus.SCHEDULED);
  const weeklyHours = new Map<string, number>();
  const scopeWeeklyHours = new Map<string, number>();
  for (const entry of entries) {
    const monday = new Date(entry.shiftDate);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const week = monday.toISOString().slice(0, 10);
    const hours = (entry.shiftEnd.getTime() - entry.shiftStart.getTime()) / 3_600_000;
    weeklyHours.set(week, (weeklyHours.get(week) ?? 0) + hours);
    const key = `${entry.brandProcessId}:${week}`;
    scopeWeeklyHours.set(key, (scopeWeeklyHours.get(key) ?? 0) + hours);
  }
  assert.ok(entries.length > 0);
  assert.ok([...weeklyHours.values()].every((hours) => hours <= 40));
  assert.ok([...scopeWeeklyHours.values()].every((hours) => hours <= 20));
  assert.ok(result.analysis.conflicts.some((conflict) => conflict.type === "STAFFING_SHORTAGE"));
  assert.ok(result.analysis.conflicts.every((conflict) => conflict.brandName && conflict.processName));
  assert.equal(result.analysis.conflicts.some((conflict) => conflict.type === "EMPLOYEE_CAPACITY_LIMIT"), false);
  assert.equal(result.analysis.conflicts.some((conflict) => conflict.type === "EMPLOYEE_ALLOCATION_LIMIT"), false);
  assert.throws(() => assertAnalysisPublishable(result.analysis), (error: unknown) =>
    error instanceof ServiceError && error.code === "ROSTER_HAS_CRITICAL_CONFLICTS",
  );
});

test("organization generation reports uncovered shifts when staffing cannot be satisfied", () => {
  const limitedEmployee: RosterEmployee = { ...employee, id: "limited", weeklyCapacityHours: 40 };
  const input = makeScopedInput({
    id: "short-staffed",
    brandId: "brand-short",
    brandName: "Short Staffed Brand",
    processId: "process-short",
    processName: "Support",
    staffingMode: "SHARED",
    employees: [{ employee: limitedEmployee, allocationPercentage: 10 }],
    minHeadcount: 1,
    minStaffing: 2,
  });
  const result = generateOrganizationMonthlyRoster([input]);
  const shortage = result.analysis.conflicts.find((conflict) => conflict.type === "STAFFING_SHORTAGE");
  assert.ok(shortage);
  assert.equal(shortage.brandName, "Short Staffed Brand");
  assert.equal(shortage.processName, "Support");
  assert.ok(result.analysis.days.some((day) => day.requiredStaff > day.scheduledStaff));
  assert.notEqual(result.analysis.coveragePercentage, null);
  assert.equal((result.analysis.coveragePercentage ?? 100) < 100, true);
});

test("date and time edits use the selected date Working Rule and return revalidation findings", () => {
  const rule = makeRule({ workStartTime: time("08:00"), workEndTime: time("18:00") });
  const input = makeInput({
    rules: [rule],
    scope: { ...makeInput().scope, timezone: "America/New_York" },
  });
  const proposal = proposeRosterEntrySchedule(input, employee.id, "2027-02-02", "10:00", "18:00", []);
  assert.ok(proposal.entry);
  assert.equal(proposal.entry.shiftDate.toISOString().slice(0, 10), "2027-02-02");
  assert.equal(proposal.entry.shiftStart.toISOString(), "2027-02-02T15:00:00.000Z");
  assert.equal(proposal.entry.shiftEnd.toISOString(), "2027-02-02T23:00:00.000Z");
  const outsideWindow = proposeRosterEntrySchedule(input, employee.id, "2027-02-02", "10:00", "19:00", []);
  assert.equal(outsideWindow.entry, null);
  assert.match(outsideWindow.reason ?? "", /within 08:00–18:00/);

  const leaveInput = { ...input, leaves: [makeLeave({ startDate: utcDate("2027-02-02"), endDate: utcDate("2027-02-02") })] };
  const revalidated = analyzeRosterEntries(leaveInput, [proposal.entry]);
  assert.ok(revalidated.conflicts.some((conflict) =>
    conflict.type === "APPROVED_LEAVE_CONFLICT" && conflict.date === "2027-02-02"));
});

test("schedule edit validation and audit values preserve previous and updated timestamps", () => {
  assert.deepEqual(validateRosterScheduleEditInput({
    shiftDate: "2027-02-02",
    startTime: "09:00",
    endTime: "15:00",
  }), { shiftDate: "2027-02-02", startTime: "09:00", endTime: "15:00" });
  assert.throws(() => validateRosterScheduleEditInput({ shiftDate: "2027-02-30", startTime: "09:00", endTime: "17:00" }));
  assert.throws(() => validateRosterScheduleEditInput({ shiftDate: "2027-02-02", startTime: "25:00", endTime: "17:00" }));
  assert.deepEqual(rosterScheduleAuditValues(
    { shiftDate: utcDate("2027-02-01"), shiftStart: new Date("2027-02-01T09:00:00.000Z"), shiftEnd: new Date("2027-02-01T17:00:00.000Z") },
    { shiftDate: utcDate("2027-02-02"), shiftStart: new Date("2027-02-02T14:00:00.000Z"), shiftEnd: new Date("2027-02-02T20:00:00.000Z") },
  ), {
    previousValue: { shiftDate: "2027-02-01", shiftStart: "2027-02-01T09:00:00.000Z", shiftEnd: "2027-02-01T17:00:00.000Z" },
    updatedValue: { shiftDate: "2027-02-02", shiftStart: "2027-02-02T14:00:00.000Z", shiftEnd: "2027-02-02T20:00:00.000Z" },
  });
});

test("organization generation payload validates the requested period", () => {
  assert.deepEqual(validateOrganizationGenerationInput({ year: 2027, month: 2 }), { year: 2027, month: 2 });
  assert.throws(() => validateOrganizationGenerationInput({ year: 2027, month: 14 }), (error: unknown) =>
    error instanceof ServiceError && error.statusCode === 400,
  );
});

test("shift schedule edit audit serialization preserves ENTRY_UPDATED diffs and recalculates shortages", () => {
  const input = makeInput({
    year: 2027,
    month: 1,
    rules: [makeRule({ effectiveFrom: utcDate("2026-12-15") })],
    assignments: [makeAssignment(employee, { effectiveFrom: utcDate("2025-01-01") })],
  });
  const jan7Proposal = proposeRosterEntrySchedule(input, employee.id, "2027-01-07", "09:00", "17:00", []);
  assert.ok(jan7Proposal.entry);
  const jan8Proposal = proposeRosterEntrySchedule(input, employee.id, "2027-01-08", "09:00", "17:00", []);
  assert.ok(jan8Proposal.entry);

  const revalidatedAfterMove = analyzeRosterEntries(input, [jan8Proposal.entry]);
  assert.ok(
    revalidatedAfterMove.conflicts.some(
      (conflict) => conflict.type === "STAFFING_SHORTAGE" && conflict.date === "2027-01-07",
    ),
  );
  assert.equal(
    revalidatedAfterMove.conflicts.some(
      (conflict) => conflict.type === "STAFFING_SHORTAGE" && conflict.date === "2027-01-08",
    ),
    false,
  );

  const auditValues = rosterScheduleAuditValues(jan7Proposal.entry, jan8Proposal.entry);
  const serialized = serializeRosterChangeLog({
    id: "log-edit-1",
    rosterEntryId: "entry-1",
    changeType: RosterChangeType.ENTRY_UPDATED,
    fieldChanged: "shiftDate,shiftStart,shiftEnd",
    previousValue: auditValues.previousValue,
    updatedValue: auditValues.updatedValue,
    reason: "Shift date and time changed during draft review; eligibility, Working Rules, capacity, overlap, rest, and coverage were revalidated.",
    actorName: null,
    changedAt: new Date("2026-12-16T15:00:00.000Z"),
  });

  assert.equal(serialized.changeType, RosterChangeType.ENTRY_UPDATED);
  assert.equal(serialized.rosterEntryId, "entry-1");
  assert.deepEqual(serialized.previousValue, auditValues.previousValue);
  assert.deepEqual(serialized.updatedValue, auditValues.updatedValue);
});
