import assert from "node:assert/strict";
import test from "node:test";
import {
  CompOffStatus,
  DayOfWeek,
  HolidayScope,
  LeaveType,
  WeeklyOffPatternType,
} from "@/generated/prisma/browser";
import { ServiceError } from "@/lib/errors";
import {
  findOverlappingRange,
  validateHolidayPayload,
  validateLeaveCreatePayload,
  validateCompOffCreatePayload,
  validateCompOffTransitionPayload,
  validateWeeklyOffPatternPayload,
} from "@/lib/validators/governance";

test("date validation rejects impossible calendar dates", () => {
  assert.throws(
    () => validateLeaveCreatePayload({
      employeeId: "employee-1",
      leaveType: LeaveType.CASUAL,
      startDate: "2026-02-29",
      endDate: "2026-03-01",
      isHalfDay: false,
      reason: "Family event",
    }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.startDate !== undefined,
  );
});

test("leave dates are inclusive, half-day requests are one day, and overlap checks include shared days", () => {
  const halfDay = validateLeaveCreatePayload({
    employeeId: "employee-1",
    leaveType: LeaveType.SICK,
    startDate: "2026-05-11",
    endDate: "2026-05-11",
    isHalfDay: true,
    reason: "Medical appointment",
  });
  assert.equal(halfDay.totalDays, 0.5);

  const range = [{ startDate: new Date("2026-05-12T00:00:00.000Z"), endDate: new Date("2026-05-14T00:00:00.000Z") }];
  assert.equal(Boolean(findOverlappingRange(new Date("2026-05-14T00:00:00.000Z"), new Date("2026-05-15T00:00:00.000Z"), range)), true);
  assert.equal(findOverlappingRange(new Date("2026-05-15T00:00:00.000Z"), new Date("2026-05-16T00:00:00.000Z"), range), undefined);

  assert.throws(
    () => validateLeaveCreatePayload({
      employeeId: "employee-1",
      leaveType: LeaveType.CASUAL,
      startDate: "2026-05-11",
      endDate: "2026-05-12",
      isHalfDay: true,
      reason: "Appointment",
    }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.isHalfDay !== undefined,
  );
});

test("weekly-off patterns require valid cycles and unique days per cycle week", () => {
  const valid = validateWeeklyOffPatternPayload({
    employeeId: "employee-1",
    patternType: WeeklyOffPatternType.ALTERNATE,
    cycleWeeks: 2,
    effectiveFrom: "2026-01-05",
    offDays: [
      { weekNumberInCycle: 1, dayOfWeek: DayOfWeek.SUNDAY, isFullDay: true },
      { weekNumberInCycle: 2, dayOfWeek: DayOfWeek.SATURDAY, isFullDay: false },
    ],
  });
  assert.equal(valid.cycleWeeks, 2);
  assert.equal(valid.offDays[1]?.isFullDay, false);

  assert.throws(
    () => validateWeeklyOffPatternPayload({
      employeeId: "employee-1",
      patternType: WeeklyOffPatternType.ALTERNATE,
      cycleWeeks: 2,
      effectiveFrom: "2026-01-05",
      offDays: [
        { weekNumberInCycle: 1, dayOfWeek: DayOfWeek.SUNDAY },
        { weekNumberInCycle: 1, dayOfWeek: DayOfWeek.SUNDAY },
      ],
    }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.offDays !== undefined,
  );
});

test("holiday scopes require one matching target and reject contradictory targets", () => {
  const company = validateHolidayPayload({
    name: "Founders Day",
    date: "2026-08-15",
    scope: HolidayScope.COMPANY_WIDE,
  });
  assert.equal(company.brandId, null);
  assert.equal(company.brandProcessId, null);

  assert.throws(
    () => validateHolidayPayload({
      name: "Brand Day",
      date: "2026-08-15",
      scope: HolidayScope.BRAND,
      brandId: "brand-1",
      brandProcessId: "brand-process-1",
    }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.brandProcessId !== undefined,
  );

  assert.throws(
    () => validateHolidayPayload({
      name: "Process Day",
      date: "2026-08-15",
      scope: HolidayScope.BRAND_PROCESS,
      brandId: "brand-1",
      brandProcessId: "brand-process-1",
    }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.brandId !== undefined,
  );
});

test("comp-off date windows and status payloads reject invalid transitions", () => {
  assert.throws(
    () => validateCompOffCreatePayload({
      employeeId: "employee-1",
      earnedDate: "2026-06-10",
      availableFrom: "2026-06-09",
      expiresAt: "2026-06-20",
    }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.availableFrom !== undefined,
  );

  assert.throws(
    () => validateCompOffTransitionPayload({ status: CompOffStatus.PENDING_APPROVAL }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.status !== undefined,
  );
  assert.throws(
    () => validateCompOffTransitionPayload({ status: CompOffStatus.AVAILABLE }),
    (error: unknown) => error instanceof ServiceError && error.fieldErrors?.approvedById !== undefined,
  );
});
