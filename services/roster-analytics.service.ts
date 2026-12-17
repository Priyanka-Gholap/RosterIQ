import {
  HolidayScope,
  RequestStatus,
  RosterStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import { getPrismaClient } from "@/lib/prisma";
import {
  buildMonthlyOperationalSnapshot,
  type AnalyticsEmployeeSource,
  type AnalyticsPodSource,
  type AnalyticsScopeSource,
  type MonthlyOperationalSnapshot,
} from "@/lib/roster-analytics";
import {
  rosterDateString,
  type RosterEngineInput,
  type RosterEntryDraft,
} from "@/lib/roster-engine";

export interface PeriodOption {
  year: number;
  month: number;
  label: string;
  rosterCount: number;
}

export interface DashboardOperationalSummary {
  snapshot: MonthlyOperationalSnapshot;
  availablePeriods: PeriodOption[];
  upcomingLeaves: Array<{
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    podName: string | null;
    leaveType: string;
    status: RequestStatus;
    startDate: string;
    endDate: string;
    totalDays: number;
    isHalfDay: boolean;
    reason: string;
  }>;
  recentActivity: Array<{
    id: string;
    rosterId: string;
    rosterTitle: string;
    scopeBrandProcessId: string | null;
    changeType: string;
    reason: string;
    actorName: string | null;
    changedAt: string;
  }>;
}

function validatePeriod(year: number, month: number): void {
  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    throw new ServiceError("Year must be between 1900 and 2200.", {
      statusCode: 400,
      code: "INVALID_ROSTER_PERIOD",
    });
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new ServiceError("Month must be between 1 and 12.", {
      statusCode: 400,
      code: "INVALID_ROSTER_PERIOD",
    });
  }
}

export async function resolvePeriodOrLatest(
  yearParam?: number | null,
  monthParam?: number | null,
): Promise<{ year: number; month: number }> {
  if (yearParam && monthParam) {
    validatePeriod(yearParam, monthParam);
    return { year: yearParam, month: monthParam };
  }
  const prisma = getPrismaClient();
  const latest = await prisma.roster.findFirst({
    where: { status: { not: RosterStatus.ARCHIVED } },
    orderBy: [{ year: "desc" }, { month: "desc" }, { version: "desc" }],
    select: { year: true, month: true },
  });
  if (latest) return latest;
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

export async function listAvailablePeriods(): Promise<PeriodOption[]> {
  const prisma = getPrismaClient();
  const grouped = await prisma.roster.groupBy({
    by: ["year", "month"],
    where: { status: { not: RosterStatus.ARCHIVED } },
    _count: { id: true },
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });

  const periodMap = new Map<string, PeriodOption>();
  for (const row of grouped) {
    const key = `${row.year}-${String(row.month).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(row.year, row.month - 1, 1)));
    periodMap.set(key, {
      year: row.year,
      month: row.month,
      label,
      rosterCount: row._count.id,
    });
  }

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
  const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear;

  for (const fallback of [
    { year: currentYear, month: currentMonth },
    { year: nextYear, month: nextMonth },
  ]) {
    const key = `${fallback.year}-${String(fallback.month).padStart(2, "0")}`;
    if (!periodMap.has(key)) {
      const label = new Intl.DateTimeFormat("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(fallback.year, fallback.month - 1, 1)));
      periodMap.set(key, {
        year: fallback.year,
        month: fallback.month,
        label,
        rosterCount: 0,
      });
    }
  }

  return [...periodMap.values()].sort(
    (a, b) => b.year - a.year || b.month - a.month,
  );
}

export async function loadOrganizationEngineInputs(
  year: number,
  month: number,
): Promise<{
  scopes: AnalyticsScopeSource[];
  pods: AnalyticsPodSource[];
  employees: AnalyticsEmployeeSource[];
  holidays: Awaited<ReturnType<ReturnType<typeof getPrismaClient>["holiday"]["findMany"]>>;
  leaves: Array<
    Prisma.LeaveRequestGetPayload<{
      include: {
        compOff: {
          select: {
            id: true;
            employeeId: true;
            status: true;
            availableFrom: true;
            expiresAt: true;
            usedDate: true;
            usedLeaveRequestId: true;
          };
        };
      };
    }>
  >;
  weeklyOffPatterns: Prisma.WeeklyOffPatternGetPayload<{ include: { offDays: true } }>[];
  allAssignments: Prisma.EmployeeAssignmentGetPayload<{
    include: {
      brandProcess: {
        include: {
          brand: { select: { id: true, name: true } };
          process: { select: { id: true, name: true } };
        };
      };
    };
  }>[];
}> {
  validatePeriod(year, month);
  const prisma = getPrismaClient();
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));

  const [
    scopeRecords,
    podRecords,
    employeeRecords,
    holidayRecords,
    leaveRecords,
    weeklyOffRecords,
    assignmentRecords,
    rosterRecords,
  ] = await Promise.all([
    prisma.brandProcess.findMany({
      where: {
        isActive: true,
        brand: { isActive: true },
        process: { isActive: true },
      },
      include: {
        brand: { select: { id: true, code: true, name: true, description: true, isActive: true } },
        process: { select: { id: true, code: true, name: true, description: true, isActive: true } },
        workingRules: {
          where: {
            isActive: true,
            effectiveFrom: { lte: last },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
          },
          include: { operatingDays: true },
          orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ brand: { name: "asc" } }, { process: { name: "asc" } }],
    }),
    prisma.pod.findMany({
      include: {
        lead: { select: { id: true, employeeCode: true, name: true } },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.employee.findMany({
      include: {
        pod: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ isActive: "desc" }, { employeeCode: "asc" }],
    }),
    prisma.holiday.findMany({
      where: { date: { gte: first, lte: last } },
      orderBy: [{ date: "asc" }, { name: "asc" }],
    }),
    prisma.leaveRequest.findMany({
      where: {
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
    prisma.weeklyOffPattern.findMany({
      where: {
        isActive: true,
        effectiveFrom: { lte: last },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
      },
      include: { offDays: true },
    }),
    prisma.employeeAssignment.findMany({
      where: {
        effectiveFrom: { lte: last },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
      },
      include: {
        employee: {
          include: { pod: { select: { id: true, name: true } } },
        },
        brandProcess: {
          include: {
            brand: { select: { id: true, name: true } },
            process: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ role: "asc" }, { employee: { name: "asc" } }, { id: "asc" }],
    }),
    prisma.roster.findMany({
      where: {
        year,
        month,
        status: { not: RosterStatus.ARCHIVED },
      },
      include: {
        entries: {
          orderBy: [{ shiftDate: "asc" }, { shiftStart: "asc" }],
        },
      },
      orderBy: [{ version: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const rosterByScope = new Map<string, (typeof rosterRecords)[number]>();
  for (const r of rosterRecords) {
    if (!r.scopeBrandProcessId) continue;
    // Prefer PUBLISHED over UNDER_REVIEW/DRAFT, or latest version (already ordered by version desc)
    const existing = rosterByScope.get(r.scopeBrandProcessId);
    if (!existing || (r.status === RosterStatus.PUBLISHED && existing.status !== RosterStatus.PUBLISHED)) {
      rosterByScope.set(r.scopeBrandProcessId, r);
    }
  }

  const employeeNameMap = new Map(employeeRecords.map((e) => [e.id, e.name]));

  const scopes: AnalyticsScopeSource[] = scopeRecords.map((record) => {
    const scopeAssignments = assignmentRecords.filter(
      (a) => a.brandProcessId === record.id,
    );
    const scopeEmpIds = new Set(scopeAssignments.map((a) => a.employeeId));
    const scopeHolidays = holidayRecords.filter(
      (h) =>
        h.scope === HolidayScope.COMPANY_WIDE ||
        (h.scope === HolidayScope.BRAND && h.brandId === record.brandId) ||
        (h.scope === HolidayScope.BRAND_PROCESS && h.brandProcessId === record.id),
    );
    const scopeLeaves = leaveRecords.filter((l) => scopeEmpIds.has(l.employeeId));
    const scopeWeeklyOffs = weeklyOffRecords.filter((w) => scopeEmpIds.has(w.employeeId));

    const engineInput: RosterEngineInput = {
      year,
      month,
      scope: {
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
      },
      rules: record.workingRules.map((rule) => ({
        ...rule,
        dailyWorkingHours: Number(rule.dailyWorkingHours),
      })),
      assignments: scopeAssignments.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        brandProcessId: a.brandProcessId,
        role: a.role,
        status: a.status,
        allocationPercentage: a.allocationPercentage,
        effectiveFrom: a.effectiveFrom,
        effectiveTo: a.effectiveTo,
        employee: {
          id: a.employee.id,
          employeeCode: a.employee.employeeCode,
          name: a.employee.name,
          isActive: a.employee.isActive,
          joiningDate: a.employee.joiningDate,
          exitDate: a.employee.exitDate,
          weeklyCapacityHours: Number(a.employee.weeklyCapacityHours),
          podId: a.employee.podId,
          podName: a.employee.pod?.name ?? null,
        },
      })),
      holidays: scopeHolidays,
      leaves: scopeLeaves,
      weeklyOffPatterns: scopeWeeklyOffs,
      existingEntries: [],
    };

    const rosterRecord = rosterByScope.get(record.id);
    const serializedRoster = rosterRecord
      ? {
          id: rosterRecord.id,
          version: rosterRecord.version,
          status: rosterRecord.status,
          title: rosterRecord.title,
          entries: rosterRecord.entries.map((e): RosterEntryDraft & { id: string } => ({
            id: e.id,
            employeeId: e.employeeId,
            brandId: e.brandId,
            processId: e.processId,
            brandProcessId: e.brandProcessId ?? record.id,
            assignmentId: e.assignmentId ?? "",
            shiftDate: e.shiftDate,
            shiftStart: e.shiftStart,
            shiftEnd: e.shiftEnd,
            entryStatus: e.entryStatus,
            isOverride: e.isOverride,
            notes: e.notes,
            employeeNameSnapshot:
              e.employeeNameSnapshot ?? employeeNameMap.get(e.employeeId) ?? "",
            brandNameSnapshot: e.brandNameSnapshot ?? record.brand.name,
            processNameSnapshot: e.processNameSnapshot ?? record.process.name,
          })),
        }
      : null;

    return {
      engineInput,
      brandCode: record.brand.code,
      brandDescription: record.brand.description,
      processCode: record.process.code,
      processDescription: record.process.description,
      roster: serializedRoster,
    };
  });

  const pods: AnalyticsPodSource[] = podRecords.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    isActive: p.isActive,
    lead: p.lead,
  }));

  const employees: AnalyticsEmployeeSource[] = employeeRecords.map((e) => ({
    id: e.id,
    employeeCode: e.employeeCode,
    name: e.name,
    email: e.email,
    designation: e.designation,
    employmentType: e.employmentType,
    isActive: e.isActive,
    joiningDate: e.joiningDate,
    exitDate: e.exitDate,
    timezone: e.timezone,
    weeklyCapacityHours: Number(e.weeklyCapacityHours),
    podId: e.podId,
    podName: e.pod?.name ?? null,
    podCode: e.pod?.code ?? null,
  }));

  return {
    scopes,
    pods,
    employees,
    holidays: holidayRecords,
    leaves: leaveRecords,
    weeklyOffPatterns: weeklyOffRecords,
    allAssignments: assignmentRecords,
  };
}

export async function getMonthlyOperationalSnapshot(params: {
  year?: number | null;
  month?: number | null;
}): Promise<{ snapshot: MonthlyOperationalSnapshot; availablePeriods: PeriodOption[] }> {
  const { year, month } = await resolvePeriodOrLatest(params.year, params.month);
  const [loaded, availablePeriods] = await Promise.all([
    loadOrganizationEngineInputs(year, month),
    listAvailablePeriods(),
  ]);

  const snapshot = buildMonthlyOperationalSnapshot({
    year,
    month,
    scopes: loaded.scopes,
    pods: loaded.pods,
    employees: loaded.employees,
    allHolidays: loaded.holidays,
    allLeaves: loaded.leaves,
    allWeeklyOffPatterns: loaded.weeklyOffPatterns,
    allAssignments: loaded.allAssignments.map((a) => ({
      id: a.id,
      employeeId: a.employeeId,
      brandProcessId: a.brandProcessId,
      brandId: a.brandProcess.brand.id,
      brandName: a.brandProcess.brand.name,
      processId: a.brandProcess.process.id,
      processName: a.brandProcess.process.name,
      staffingMode: a.brandProcess.staffingMode,
      role: a.role,
      status: a.status,
      allocationPercentage: a.allocationPercentage,
      effectiveFrom: a.effectiveFrom,
      effectiveTo: a.effectiveTo,
    })),
  });

  return { snapshot, availablePeriods };
}

export async function getDashboardOperationalSummary(params?: {
  year?: number | null;
  month?: number | null;
}): Promise<DashboardOperationalSummary> {
  const prisma = getPrismaClient();
  const [{ snapshot, availablePeriods }, upcomingLeaveRows, recentLogRows] =
    await Promise.all([
      getMonthlyOperationalSnapshot({
        year: params?.year,
        month: params?.month,
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: { in: [RequestStatus.APPROVED, RequestStatus.PENDING] },
          endDate: {
            gte: new Date(
              Date.UTC(
                new Date().getUTCFullYear(),
                new Date().getUTCMonth(),
                new Date().getUTCDate(),
              ),
            ),
          },
        },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              name: true,
              pod: { select: { name: true } },
            },
          },
        },
        orderBy: [{ startDate: "asc" }, { createdAt: "desc" }],
        take: 10,
      }),
      prisma.rosterChangeLog.findMany({
        include: {
          roster: {
            select: {
              id: true,
              title: true,
              year: true,
              month: true,
              version: true,
              scopeBrandProcessId: true,
            },
          },
        },
        orderBy: { changedAt: "desc" },
        take: 12,
      }),
    ]);

  return {
    snapshot,
    availablePeriods,
    upcomingLeaves: upcomingLeaveRows.map((l) => ({
      id: l.id,
      employeeId: l.employeeId,
      employeeCode: l.employee.employeeCode,
      employeeName: l.employee.name,
      podName: l.employee.pod?.name ?? null,
      leaveType: l.leaveType,
      status: l.status,
      startDate: rosterDateString(l.startDate),
      endDate: rosterDateString(l.endDate),
      totalDays: Number(l.totalDays),
      isHalfDay: l.isHalfDay,
      reason: l.reason,
    })),
    recentActivity: recentLogRows.map((log) => ({
      id: log.id,
      rosterId: log.rosterId,
      rosterTitle:
        log.roster.title ??
        `${log.roster.year}-${String(log.roster.month).padStart(2, "0")} v${log.roster.version}`,
      scopeBrandProcessId: log.roster.scopeBrandProcessId,
      changeType: log.changeType,
      reason: log.reason,
      actorName: log.actorName,
      changedAt: log.changedAt.toISOString(),
    })),
  };
}
