import type { DayOfWeek, Prisma } from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import {
  toIsoDateString,
  type PaginatedResult,
  type PaginationParams,
} from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import {
  datesOverlap,
  formatTimeHHMM,
  ORDERED_DAYS,
  validateWorkingRulePayload,
} from "@/lib/validators/governance";

export interface WorkingRuleOperatingDayDTO {
  id: string;
  dayOfWeek: DayOfWeek;
  isOperating: boolean;
  minStaffingOverride: number | null;
  workStartTimeOverride: string | null;
  workEndTimeOverride: string | null;
}

export interface WorkingRuleDTO {
  id: string;
  brandProcessId: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: string;
  timezone: string;
  name: string | null;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  workStartTime: string;
  workEndTime: string;
  crossesMidnight: boolean;
  dailyWorkingHours: number;
  minStaffing: number;
  maxStaffing: number | null;
  operatesOnSundays: boolean;
  operatesOnPublicHolidays: boolean;
  maxConsecutiveWorkDays: number;
  minRestHoursBetweenShift: number;
  notes: string | null;
  operatingDays: WorkingRuleOperatingDayDTO[];
}

export interface WorkingRuleListResponse extends PaginatedResult<WorkingRuleDTO> {
  brandProcesses: Array<{
    id: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    staffingMode: string;
    timezone: string;
    isActive: boolean;
    activeRuleCount: number;
  }>;
  brands: Array<{ id: string; name: string }>;
  processes: Array<{ id: string; name: string }>;
}

const workingRuleInclude = {
  brandProcess: {
    include: {
      brand: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
    },
  },
  operatingDays: true,
} satisfies Prisma.WorkingRuleInclude;

type WorkingRuleRecord = Prisma.WorkingRuleGetPayload<{
  include: typeof workingRuleInclude;
}>;

function serializeWorkingRule(record: WorkingRuleRecord): WorkingRuleDTO {
  const dayOrder = new Map(ORDERED_DAYS.map((day, idx) => [day, idx]));
  const sortedDays = [...record.operatingDays].sort(
    (a, b) => (dayOrder.get(a.dayOfWeek) ?? 99) - (dayOrder.get(b.dayOfWeek) ?? 99),
  );

  return {
    id: record.id,
    brandProcessId: record.brandProcessId,
    brandId: record.brandProcess.brand.id,
    brandName: record.brandProcess.brand.name,
    processId: record.brandProcess.process.id,
    processName: record.brandProcess.process.name,
    staffingMode: record.brandProcess.staffingMode,
    timezone: record.brandProcess.timezone,
    name: record.name,
    isActive: record.isActive,
    effectiveFrom: toIsoDateString(record.effectiveFrom) ?? "",
    effectiveTo: toIsoDateString(record.effectiveTo),
    workStartTime: formatTimeHHMM(record.workStartTime) ?? "09:00",
    workEndTime: formatTimeHHMM(record.workEndTime) ?? "17:00",
    crossesMidnight: record.crossesMidnight,
    dailyWorkingHours: Number(record.dailyWorkingHours),
    minStaffing: record.minStaffing,
    maxStaffing: record.maxStaffing,
    operatesOnSundays: record.operatesOnSundays,
    operatesOnPublicHolidays: record.operatesOnPublicHolidays,
    maxConsecutiveWorkDays: record.maxConsecutiveWorkDays,
    minRestHoursBetweenShift: record.minRestHoursBetweenShift,
    notes: record.notes,
    operatingDays: sortedDays.map((day) => ({
      id: day.id,
      dayOfWeek: day.dayOfWeek,
      isOperating: day.isOperating,
      minStaffingOverride: day.minStaffingOverride,
      workStartTimeOverride: formatTimeHHMM(day.workStartTimeOverride),
      workEndTimeOverride: formatTimeHHMM(day.workEndTimeOverride),
    })),
  };
}

async function assertNoOverlappingActiveRule(
  tx: Prisma.TransactionClient,
  brandProcessId: string,
  effectiveFrom: Date,
  effectiveTo: Date | null,
  excludeId?: string,
) {
  const activeRules = await tx.workingRule.findMany({
    where: {
      brandProcessId,
      isActive: true,
      id: excludeId ? { not: excludeId } : undefined,
    },
    select: {
      id: true,
      name: true,
      effectiveFrom: true,
      effectiveTo: true,
    },
  });

  const conflict = activeRules.find((other) =>
    datesOverlap(effectiveFrom, effectiveTo, other.effectiveFrom, other.effectiveTo),
  );

  if (conflict) {
    throw new ServiceError(
      `An active working rule (${conflict.name || toIsoDateString(conflict.effectiveFrom)}) already covers overlapping dates for this brand & process.`,
      {
        statusCode: 409,
        code: "OVERLAPPING_WORKING_RULE",
        fieldErrors: {
          effectiveFrom:
            "Overlaps an existing active rule for this Brand & Process.",
        },
      },
    );
  }
}

async function assertBrandProcessCanBeActiveRule(
  tx: Prisma.TransactionClient,
  brandProcessId: string,
) {
  const brandProcess = await tx.brandProcess.findUnique({
    where: { id: brandProcessId },
    select: {
      isActive: true,
      brand: { select: { isActive: true } },
      process: { select: { isActive: true } },
    },
  });
  if (
    !brandProcess ||
    !brandProcess.isActive ||
    !brandProcess.brand.isActive ||
    !brandProcess.process.isActive
  ) {
    throw new ServiceError(
      "Active working rules require an active Brand & Process configuration.",
      {
        statusCode: 409,
        code: "INACTIVE_BRAND_PROCESS",
        fieldErrors: { brandProcessId: "Choose an active Brand & Process." },
      },
    );
  }
}

export async function listWorkingRules(params: {
  search?: string;
  brandId?: string;
  processId?: string;
  status?: string;
  pagination: PaginationParams;
}): Promise<WorkingRuleListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.WorkingRuleWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { notes: { contains: search, mode: "insensitive" } },
      { brandProcess: { brand: { name: { contains: search, mode: "insensitive" } } } },
      { brandProcess: { process: { name: { contains: search, mode: "insensitive" } } } },
    ];
  }

  if (params.status === "active") {
    where.isActive = true;
  } else if (params.status === "inactive") {
    where.isActive = false;
  }

  if (params.brandId && params.brandId !== "all") {
    where.brandProcess = {
      ...(where.brandProcess as Prisma.BrandProcessWhereInput | undefined),
      brandId: params.brandId,
    };
  }

  if (params.processId && params.processId !== "all") {
    where.brandProcess = {
      ...(where.brandProcess as Prisma.BrandProcessWhereInput | undefined),
      processId: params.processId,
    };
  }

  const { page, pageSize } = params.pagination;

  const [total, records, brandProcesses, brands, processes] = await Promise.all([
    prisma.workingRule.count({ where }),
    prisma.workingRule.findMany({
      where,
      include: workingRuleInclude,
      orderBy: [
        { isActive: "desc" },
        { brandProcess: { brand: { name: "asc" } } },
        { brandProcess: { process: { name: "asc" } } },
        { effectiveFrom: "desc" },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.brandProcess.findMany({
      include: {
        brand: { select: { id: true, name: true, isActive: true } },
        process: { select: { id: true, name: true, isActive: true } },
        _count: { select: { workingRules: { where: { isActive: true } } } },
      },
      orderBy: [{ brand: { name: "asc" } }, { process: { name: "asc" } }],
    }),
    prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.process.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return {
    items: records.map(serializeWorkingRule),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    brandProcesses: brandProcesses.map((bp) => ({
      id: bp.id,
      brandId: bp.brand.id,
      brandName: bp.brand.name,
      processId: bp.process.id,
      processName: bp.process.name,
      staffingMode: bp.staffingMode,
      timezone: bp.timezone,
      isActive: bp.isActive && bp.brand.isActive && bp.process.isActive,
      activeRuleCount: bp._count.workingRules,
    })),
    brands,
    processes,
  };
}

export async function createWorkingRule(raw: unknown): Promise<WorkingRuleDTO> {
  const input = validateWorkingRulePayload(raw);
  const prisma = getPrismaClient();

  const created = await prisma.$transaction(async (tx) => {
    const bp = await tx.brandProcess.findUnique({
      where: { id: input.brandProcessId },
      select: { id: true },
    });
    if (!bp) {
      throw new ServiceError("Selected Brand & Process configuration does not exist.", {
        statusCode: 400,
        code: "INVALID_BRAND_PROCESS",
        fieldErrors: { brandProcessId: "Selected Brand & Process does not exist." },
      });
    }

    if (input.isActive) {
      await assertBrandProcessCanBeActiveRule(tx, input.brandProcessId);
      await assertNoOverlappingActiveRule(
        tx,
        input.brandProcessId,
        input.effectiveFrom,
        input.effectiveTo,
      );
    }

    return tx.workingRule.create({
      data: {
        brandProcessId: input.brandProcessId,
        name: input.name,
        isActive: input.isActive,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo,
        workStartTime: input.workStartTime,
        workEndTime: input.workEndTime,
        crossesMidnight: input.crossesMidnight,
        dailyWorkingHours: input.dailyWorkingHours,
        minStaffing: input.minStaffing,
        maxStaffing: input.maxStaffing,
        operatesOnSundays: input.operatesOnSundays,
        operatesOnPublicHolidays: input.operatesOnPublicHolidays,
        maxConsecutiveWorkDays: input.maxConsecutiveWorkDays,
        minRestHoursBetweenShift: input.minRestHoursBetweenShift,
        notes: input.notes,
        operatingDays: {
          create: input.operatingDays,
        },
      },
      include: workingRuleInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeWorkingRule(created);
}

export async function updateWorkingRule(
  id: string,
  raw: unknown,
): Promise<WorkingRuleDTO> {
  const input = validateWorkingRulePayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.workingRule.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new ServiceError("Working rule not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    const bp = await tx.brandProcess.findUnique({
      where: { id: input.brandProcessId },
      select: { id: true },
    });
    if (!bp) {
      throw new ServiceError("Selected Brand & Process configuration does not exist.", {
        statusCode: 400,
        code: "INVALID_BRAND_PROCESS",
        fieldErrors: { brandProcessId: "Selected Brand & Process does not exist." },
      });
    }

    if (input.isActive) {
      await assertBrandProcessCanBeActiveRule(tx, input.brandProcessId);
      await assertNoOverlappingActiveRule(
        tx,
        input.brandProcessId,
        input.effectiveFrom,
        input.effectiveTo,
        id,
      );
    }

    await tx.workingRuleOperatingDay.deleteMany({
      where: { workingRuleId: id },
    });

    return tx.workingRule.update({
      where: { id },
      data: {
        brandProcessId: input.brandProcessId,
        name: input.name,
        isActive: input.isActive,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo,
        workStartTime: input.workStartTime,
        workEndTime: input.workEndTime,
        crossesMidnight: input.crossesMidnight,
        dailyWorkingHours: input.dailyWorkingHours,
        minStaffing: input.minStaffing,
        maxStaffing: input.maxStaffing,
        operatesOnSundays: input.operatesOnSundays,
        operatesOnPublicHolidays: input.operatesOnPublicHolidays,
        maxConsecutiveWorkDays: input.maxConsecutiveWorkDays,
        minRestHoursBetweenShift: input.minRestHoursBetweenShift,
        notes: input.notes,
        operatingDays: {
          create: input.operatingDays,
        },
      },
      include: workingRuleInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeWorkingRule(updated);
}

export async function setWorkingRuleActiveStatus(
  id: string,
  isActive: boolean,
): Promise<WorkingRuleDTO> {
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.workingRule.findUnique({
      where: { id },
      select: {
        id: true,
        brandProcessId: true,
        effectiveFrom: true,
        effectiveTo: true,
      },
    });
    if (!existing) {
      throw new ServiceError("Working rule not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (isActive) {
      await assertBrandProcessCanBeActiveRule(tx, existing.brandProcessId);
      await assertNoOverlappingActiveRule(
        tx,
        existing.brandProcessId,
        existing.effectiveFrom,
        existing.effectiveTo,
        id,
      );
    }

    return tx.workingRule.update({
      where: { id },
      data: { isActive },
      include: workingRuleInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeWorkingRule(updated);
}

export async function deleteWorkingRule(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.workingRule.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new ServiceError("Working rule not found.", {
      statusCode: 404,
      code: "NOT_FOUND",
    });
  }

  await prisma.workingRule.delete({ where: { id } });
}
