import {
  WeeklyOffPatternType,
  type DayOfWeek,
  type Prisma,
} from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import {
  toIsoDateString,
  type PaginatedResult,
  type PaginationParams,
} from "@/lib/pagination";
import {
  getPrismaClient,
  PHASE4_TRANSACTION_MAX_WAIT_MS,
} from "@/lib/prisma";
import {
  datesOverlap,
  ORDERED_DAYS,
  validateWeeklyOffPatternPayload,
} from "@/lib/validators/governance";

export interface WeeklyOffDayDTO {
  id: string;
  weekNumberInCycle: number;
  dayOfWeek: DayOfWeek;
  isFullDay: boolean;
}

export interface WeeklyOffPatternDTO {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  patternName: string | null;
  patternType: WeeklyOffPatternType;
  cycleWeeks: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  notes: string | null;
  offDays: WeeklyOffDayDTO[];
}

export interface WeeklyOffListResponse extends PaginatedResult<WeeklyOffPatternDTO> {
  employees: Array<{
    id: string;
    employeeCode: string;
    name: string;
    isActive: boolean;
  }>;
}

const weeklyOffInclude = {
  employee: {
    select: { id: true, employeeCode: true, name: true },
  },
  offDays: true,
} satisfies Prisma.WeeklyOffPatternInclude;

type WeeklyOffRecord = Prisma.WeeklyOffPatternGetPayload<{
  include: typeof weeklyOffInclude;
}>;

function serializeWeeklyOff(record: WeeklyOffRecord): WeeklyOffPatternDTO {
  const dayOrder = new Map(ORDERED_DAYS.map((d, i) => [d, i]));
  const sorted = [...record.offDays].sort((a, b) => {
    if (a.weekNumberInCycle !== b.weekNumberInCycle) {
      return a.weekNumberInCycle - b.weekNumberInCycle;
    }
    return (dayOrder.get(a.dayOfWeek) ?? 99) - (dayOrder.get(b.dayOfWeek) ?? 99);
  });

  return {
    id: record.id,
    employeeId: record.employeeId,
    employeeCode: record.employee.employeeCode,
    employeeName: record.employee.name,
    patternName: record.patternName,
    patternType: record.patternType,
    cycleWeeks: record.cycleWeeks,
    effectiveFrom: toIsoDateString(record.effectiveFrom) ?? "",
    effectiveTo: toIsoDateString(record.effectiveTo),
    isActive: record.isActive,
    notes: record.notes,
    offDays: sorted.map((d) => ({
      id: d.id,
      weekNumberInCycle: d.weekNumberInCycle,
      dayOfWeek: d.dayOfWeek,
      isFullDay: d.isFullDay,
    })),
  };
}

async function assertNoOverlappingActivePattern(
  tx: Prisma.TransactionClient,
  employeeId: string,
  effectiveFrom: Date,
  effectiveTo: Date | null,
  excludeId?: string,
) {
  const existingActive = await tx.weeklyOffPattern.findMany({
    where: {
      employeeId,
      isActive: true,
      id: excludeId ? { not: excludeId } : undefined,
    },
    select: { id: true, patternName: true, effectiveFrom: true, effectiveTo: true },
  });

  const conflict = existingActive.find((other) =>
    datesOverlap(effectiveFrom, effectiveTo, other.effectiveFrom, other.effectiveTo),
  );

  if (conflict) {
    throw new ServiceError(
      `Employee already has an active weekly-off pattern (${conflict.patternName || toIsoDateString(conflict.effectiveFrom)}) overlapping these dates.`,
      {
        statusCode: 409,
        code: "OVERLAPPING_WEEKLY_OFF",
        fieldErrors: {
          effectiveFrom: "Overlaps an existing active weekly-off pattern for this employee.",
        },
      },
    );
  }
}

export async function listWeeklyOffPatterns(params: {
  search?: string;
  employeeId?: string;
  patternType?: string;
  status?: string;
  pagination: PaginationParams;
}): Promise<WeeklyOffListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.WeeklyOffPatternWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { patternName: { contains: search, mode: "insensitive" } },
      { employee: { name: { contains: search, mode: "insensitive" } } },
      { employee: { employeeCode: { contains: search, mode: "insensitive" } } },
    ];
  }

  if (params.employeeId && params.employeeId !== "all") {
    where.employeeId = params.employeeId;
  }

  if (
    params.patternType &&
    params.patternType !== "all" &&
    Object.values(WeeklyOffPatternType).includes(
      params.patternType as WeeklyOffPatternType,
    )
  ) {
    where.patternType = params.patternType as WeeklyOffPatternType;
  }

  if (params.status === "active") {
    where.isActive = true;
  } else if (params.status === "inactive") {
    where.isActive = false;
  }

  const { page, pageSize } = params.pagination;

  const [total, records, employees] = await Promise.all([
    prisma.weeklyOffPattern.count({ where }),
    prisma.weeklyOffPattern.findMany({
      where,
      include: weeklyOffInclude,
      orderBy: [
        { isActive: "desc" },
        { employee: { name: "asc" } },
        { effectiveFrom: "desc" },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.employee.findMany({
      select: { id: true, employeeCode: true, name: true, isActive: true },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
  ]);

  return {
    items: records.map(serializeWeeklyOff),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    employees,
  };
}

export async function createWeeklyOffPattern(
  raw: unknown,
): Promise<WeeklyOffPatternDTO> {
  const input = validateWeeklyOffPatternPayload(raw);
  const prisma = getPrismaClient();

  const created = await prisma.$transaction(async (tx) => {
    const employee = await tx.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, isActive: true },
    });
    if (!employee) {
      throw new ServiceError("Selected employee does not exist.", {
        statusCode: 400,
        code: "INVALID_EMPLOYEE",
        fieldErrors: { employeeId: "Selected employee does not exist." },
      });
    }
    if (input.isActive && !employee.isActive) {
      throw new ServiceError("New active weekly-off patterns require an active employee.", {
        statusCode: 400,
        code: "INACTIVE_EMPLOYEE",
        fieldErrors: { employeeId: "Select an active employee for an active pattern." },
      });
    }

    if (input.isActive) {
      await assertNoOverlappingActivePattern(
        tx,
        input.employeeId,
        input.effectiveFrom,
        input.effectiveTo,
      );
    }

    return tx.weeklyOffPattern.create({
      data: {
        employeeId: input.employeeId,
        patternName: input.patternName,
        patternType: input.patternType,
        cycleWeeks: input.cycleWeeks,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo,
        isActive: input.isActive,
        notes: input.notes,
        offDays: {
          create: input.offDays,
        },
      },
      include: weeklyOffInclude,
    });
  }, {
    isolationLevel: "Serializable",
    maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS,
  });

  return serializeWeeklyOff(created);
}

export async function updateWeeklyOffPattern(
  id: string,
  raw: unknown,
): Promise<WeeklyOffPatternDTO> {
  const input = validateWeeklyOffPatternPayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.weeklyOffPattern.findUnique({
      where: { id },
      select: { id: true, employeeId: true },
    });
    if (!existing) {
      throw new ServiceError("Weekly-off pattern not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    const employee = await tx.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, isActive: true },
    });
    if (!employee) {
      throw new ServiceError("Selected employee does not exist.", {
        statusCode: 400,
        code: "INVALID_EMPLOYEE",
        fieldErrors: { employeeId: "Selected employee does not exist." },
      });
    }
    if (input.isActive && !employee.isActive) {
      throw new ServiceError("Active weekly-off patterns require an active employee.", {
        statusCode: 400,
        code: "INACTIVE_EMPLOYEE",
        fieldErrors: { employeeId: "Select an active employee for an active pattern." },
      });
    }

    if (input.isActive) {
      await assertNoOverlappingActivePattern(
        tx,
        input.employeeId,
        input.effectiveFrom,
        input.effectiveTo,
        id,
      );
    }

    await tx.weeklyOffPatternDay.deleteMany({
      where: { patternId: id },
    });

    return tx.weeklyOffPattern.update({
      where: { id },
      data: {
        employeeId: input.employeeId,
        patternName: input.patternName,
        patternType: input.patternType,
        cycleWeeks: input.cycleWeeks,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo,
        isActive: input.isActive,
        notes: input.notes,
        offDays: {
          create: input.offDays,
        },
      },
      include: weeklyOffInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeWeeklyOff(updated);
}

export async function setWeeklyOffPatternActiveStatus(
  id: string,
  isActive: boolean,
): Promise<WeeklyOffPatternDTO> {
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.weeklyOffPattern.findUnique({
      where: { id },
      select: {
        id: true,
        employeeId: true,
        effectiveFrom: true,
        effectiveTo: true,
      },
    });
    if (!existing) {
      throw new ServiceError("Weekly-off pattern not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (isActive) {
      const employee = await tx.employee.findUnique({
        where: { id: existing.employeeId },
        select: { isActive: true },
      });
      if (!employee?.isActive) {
        throw new ServiceError("Inactive employees cannot have an active weekly-off pattern.", {
          statusCode: 409,
          code: "INACTIVE_EMPLOYEE",
        });
      }
      await assertNoOverlappingActivePattern(
        tx,
        existing.employeeId,
        existing.effectiveFrom,
        existing.effectiveTo,
        id,
      );
    }

    return tx.weeklyOffPattern.update({
      where: { id },
      data: { isActive },
      include: weeklyOffInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeWeeklyOff(updated);
}

export async function deleteWeeklyOffPattern(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.weeklyOffPattern.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new ServiceError("Weekly-off pattern not found.", {
      statusCode: 404,
      code: "NOT_FOUND",
    });
  }
  await prisma.weeklyOffPattern.delete({ where: { id } });
}
