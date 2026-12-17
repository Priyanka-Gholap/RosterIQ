import { AssignmentStatus, StaffingMode, type Prisma } from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import type { PaginatedResult, PaginationParams } from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import {
  validateBrandPayload,
  validateBrandProcessConfigPayload,
} from "@/lib/validators/management";

export interface BrandProcessSummaryDTO {
  id: string;
  processId: string;
  processName: string;
  processCode: string | null;
  processIsActive: boolean;
  staffingMode: StaffingMode;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
  isActive: boolean;
  notes: string | null;
  assignedEmployees: Array<{
    assignmentId: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    role: string;
    status: string;
    allocationPercentage: number;
  }>;
}

export interface BrandDTO {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  overallStaffingMode: "DEDICATED" | "SHARED" | "UNCONFIGURED";
  processCount: number;
  activeEmployeeCount: number;
  brandProcesses: BrandProcessSummaryDTO[];
  canDelete: boolean;
}

export interface BrandListResponse extends PaginatedResult<BrandDTO> {
  processes: Array<{ id: string; name: string; code: string | null; isActive: boolean }>;
}

const brandInclude = {
  brandProcesses: {
    include: {
      process: {
        select: { id: true, name: true, code: true, isActive: true },
      },
      assignments: {
        where: { status: { not: AssignmentStatus.ENDED } },
        include: {
          employee: {
            select: { id: true, employeeCode: true, name: true },
          },
        },
        orderBy: [{ role: "asc" as const }, { employee: { name: "asc" as const } }],
      },
    },
    orderBy: { process: { name: "asc" as const } },
  },
  _count: {
    select: {
      brandProcesses: true,
      holidays: true,
      rosterEntries: true,
    },
  },
} satisfies Prisma.BrandInclude;

type BrandRecord = Prisma.BrandGetPayload<{ include: typeof brandInclude }>;

function serializeBrand(record: BrandRecord): BrandDTO {
  const uniqueActiveEmployeeIds = new Set<string>();
  const modes = new Set<StaffingMode>();

  for (const bp of record.brandProcesses) {
    modes.add(bp.staffingMode);
    for (const asgn of bp.assignments) {
      if (asgn.status === AssignmentStatus.ACTIVE) {
        uniqueActiveEmployeeIds.add(asgn.employee.id);
      }
    }
  }

  let overallStaffingMode: BrandDTO["overallStaffingMode"] = "UNCONFIGURED";
  if (modes.has(StaffingMode.SHARED)) {
    overallStaffingMode = "SHARED";
  } else if (modes.has(StaffingMode.DEDICATED)) {
    overallStaffingMode = "DEDICATED";
  }

  const dependencyCount =
    record._count.brandProcesses +
    record._count.holidays +
    record._count.rosterEntries;

  return {
    id: record.id,
    code: record.code,
    name: record.name,
    description: record.description,
    isActive: record.isActive,
    overallStaffingMode,
    processCount: record.brandProcesses.length,
    activeEmployeeCount: uniqueActiveEmployeeIds.size,
    brandProcesses: record.brandProcesses.map((bp) => ({
      id: bp.id,
      processId: bp.process.id,
      processName: bp.process.name,
      processCode: bp.process.code,
      processIsActive: bp.process.isActive,
      staffingMode: bp.staffingMode,
      timezone: bp.timezone,
      minHeadcount: bp.minHeadcount,
      maxHeadcount: bp.maxHeadcount,
      isActive: bp.isActive,
      notes: bp.notes,
      assignedEmployees: bp.assignments.map((asgn) => ({
        assignmentId: asgn.id,
        employeeId: asgn.employee.id,
        employeeCode: asgn.employee.employeeCode,
        employeeName: asgn.employee.name,
        role: asgn.role,
        status: asgn.status,
        allocationPercentage: asgn.allocationPercentage,
      })),
    })),
    canDelete: dependencyCount === 0,
  };
}

export async function listBrands(params: {
  search?: string;
  status?: string;
  staffingMode?: string;
  pagination: PaginationParams;
}): Promise<BrandListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.BrandWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { code: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  if (params.status === "active") {
    where.isActive = true;
  } else if (params.status === "inactive") {
    where.isActive = false;
  }

  if (
    params.staffingMode &&
    Object.values(StaffingMode).includes(params.staffingMode as StaffingMode)
  ) {
    where.brandProcesses = {
      some: { staffingMode: params.staffingMode as StaffingMode },
    };
  }

  const { page, pageSize } = params.pagination;

  const [total, records, processes] = await Promise.all([
    prisma.brand.count({ where }),
    prisma.brand.findMany({
      where,
      include: brandInclude,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.process.findMany({
      select: { id: true, name: true, code: true, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    items: records.map(serializeBrand),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    processes,
  };
}

async function assertUniqueBrandFields(
  name: string,
  code: string | null,
  excludeId?: string,
) {
  const prisma = getPrismaClient();
  const orConditions: Prisma.BrandWhereInput[] = [
    { name: { equals: name, mode: "insensitive" } },
  ];
  if (code) {
    orConditions.push({ code: { equals: code, mode: "insensitive" } });
  }

  const existing = await prisma.brand.findFirst({
    where: {
      AND: [
        excludeId ? { id: { not: excludeId } } : {},
        { OR: orConditions },
      ],
    },
    select: { id: true, name: true, code: true },
  });

  if (existing) {
    const fieldErrors: Record<string, string> = {};
    if (existing.name.toLowerCase() === name.toLowerCase()) {
      fieldErrors.name = "A brand with this name already exists.";
    }
    if (code && existing.code?.toLowerCase() === code.toLowerCase()) {
      fieldErrors.code = "A brand with this code already exists.";
    }
    throw new ServiceError(
      Object.values(fieldErrors)[0] ?? "Duplicate brand.",
      {
        statusCode: 409,
        code: "DUPLICATE_BRAND",
        fieldErrors,
      },
    );
  }
}

export async function createBrand(raw: unknown): Promise<BrandDTO> {
  const prisma = getPrismaClient();
  const input = validateBrandPayload(raw);

  await assertUniqueBrandFields(input.name, input.code);

  const created = await prisma.brand.create({
    data: input,
    include: brandInclude,
  });

  return serializeBrand(created);
}

export async function updateBrand(id: string, raw: unknown): Promise<BrandDTO> {
  const prisma = getPrismaClient();
  const input = validateBrandPayload(raw);

  const existing = await prisma.brand.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new ServiceError("Brand not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  await assertUniqueBrandFields(input.name, input.code, id);

  const updated = await prisma.brand.update({
    where: { id },
    data: input,
    include: brandInclude,
  });

  return serializeBrand(updated);
}

export async function setBrandActiveStatus(
  id: string,
  isActive: boolean,
): Promise<BrandDTO> {
  const prisma = getPrismaClient();
  const existing = await prisma.brand.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new ServiceError("Brand not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  const updated = await prisma.brand.update({
    where: { id },
    data: { isActive },
    include: brandInclude,
  });

  return serializeBrand(updated);
}

export async function upsertBrandProcessForBrand(
  brandId: string,
  raw: unknown,
): Promise<BrandDTO> {
  const prisma = getPrismaClient();
  const input = validateBrandProcessConfigPayload(raw);

  const [brand, process] = await Promise.all([
    prisma.brand.findUnique({ where: { id: brandId }, select: { id: true } }),
    prisma.process.findUnique({ where: { id: input.processId }, select: { id: true } }),
  ]);

  if (!brand) {
    throw new ServiceError("Brand not found.", { statusCode: 404, code: "NOT_FOUND" });
  }
  if (!process) {
    throw new ServiceError("Selected process does not exist.", {
      statusCode: 400,
      code: "INVALID_PROCESS",
      fieldErrors: { processId: "Selected process does not exist." },
    });
  }

  await prisma.brandProcess.upsert({
    where: {
      brandId_processId: { brandId, processId: input.processId },
    },
    update: {
      staffingMode: input.staffingMode,
      timezone: input.timezone,
      minHeadcount: input.minHeadcount,
      maxHeadcount: input.maxHeadcount,
      isActive: input.isActive,
      notes: input.notes,
    },
    create: {
      brandId,
      processId: input.processId,
      staffingMode: input.staffingMode,
      timezone: input.timezone,
      minHeadcount: input.minHeadcount,
      maxHeadcount: input.maxHeadcount,
      isActive: input.isActive,
      notes: input.notes,
    },
  });

  const refreshed = await prisma.brand.findUnique({
    where: { id: brandId },
    include: brandInclude,
  });
  return serializeBrand(refreshed!);
}

export async function deleteBrand(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.brand.findUnique({
    where: { id },
    include: brandInclude,
  });
  if (!existing) {
    throw new ServiceError("Brand not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  const dto = serializeBrand(existing);
  if (!dto.canDelete) {
    throw new ServiceError(
      `Cannot delete ${existing.name} because it is linked to process configurations, holidays, or roster entries. Deactivate the brand instead.`,
      { statusCode: 409, code: "HISTORICAL_DEPENDENCY" },
    );
  }

  await prisma.brand.delete({ where: { id } });
}
