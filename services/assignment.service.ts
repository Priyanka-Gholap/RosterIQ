import {
  AssignmentRole,
  AssignmentStatus,
  StaffingMode,
  type Prisma,
} from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import { toIsoDateString, type PaginatedResult, type PaginationParams } from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import { validateAssignmentPayload } from "@/lib/validators/management";

export interface AssignmentDTO {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeIsActive: boolean;
  brandProcessId: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: StaffingMode;
  role: AssignmentRole;
  status: AssignmentStatus;
  allocationPercentage: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
  canDelete: boolean;
}

export interface AssignmentListResponse extends PaginatedResult<AssignmentDTO> {
  employees: Array<{
    id: string;
    employeeCode: string;
    name: string;
    isActive: boolean;
  }>;
  brandProcesses: Array<{
    id: string;
    brandId: string;
    brandName: string;
    processId: string;
    processName: string;
    staffingMode: StaffingMode;
    isActive: boolean;
  }>;
  brands: Array<{ id: string; name: string }>;
  processes: Array<{ id: string; name: string }>;
}

const assignmentInclude = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      name: true,
      isActive: true,
    },
  },
  brandProcess: {
    include: {
      brand: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
    },
  },
  _count: {
    select: { rosterEntries: true },
  },
} satisfies Prisma.EmployeeAssignmentInclude;

type AssignmentRecord = Prisma.EmployeeAssignmentGetPayload<{
  include: typeof assignmentInclude;
}>;

function serializeAssignment(record: AssignmentRecord): AssignmentDTO {
  return {
    id: record.id,
    employeeId: record.employee.id,
    employeeCode: record.employee.employeeCode,
    employeeName: record.employee.name,
    employeeIsActive: record.employee.isActive,
    brandProcessId: record.brandProcessId,
    brandId: record.brandProcess.brand.id,
    brandName: record.brandProcess.brand.name,
    processId: record.brandProcess.process.id,
    processName: record.brandProcess.process.name,
    staffingMode: record.brandProcess.staffingMode,
    role: record.role,
    status: record.status,
    allocationPercentage: record.allocationPercentage,
    effectiveFrom: toIsoDateString(record.effectiveFrom) ?? "",
    effectiveTo: toIsoDateString(record.effectiveTo),
    notes: record.notes,
    canDelete: record._count.rosterEntries === 0,
  };
}

function datesOverlap(
  aStart: Date,
  aEnd: Date | null,
  bStart: Date,
  bEnd: Date | null,
): boolean {
  const aFinish = aEnd ? aEnd.getTime() : Number.POSITIVE_INFINITY;
  const bFinish = bEnd ? bEnd.getTime() : Number.POSITIVE_INFINITY;
  return aStart.getTime() <= bFinish && bStart.getTime() <= aFinish;
}

async function assertAssignmentIntegrity(
  tx: Prisma.TransactionClient,
  input: {
    employeeId: string;
    brandProcessId: string;
    status: AssignmentStatus;
    allocationPercentage: number;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  },
  excludeId?: string,
) {
  const [employee, brandProcess] = await Promise.all([
    tx.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, name: true, isActive: true },
    }),
    tx.brandProcess.findUnique({
      where: { id: input.brandProcessId },
      include: {
        brand: { select: { name: true, isActive: true } },
        process: { select: { name: true, isActive: true } },
      },
    }),
  ]);

  if (!employee) {
    throw new ServiceError("Selected employee does not exist.", {
      statusCode: 400,
      code: "INVALID_EMPLOYEE",
      fieldErrors: { employeeId: "Selected employee does not exist." },
    });
  }
  if (!employee.isActive && input.status === AssignmentStatus.ACTIVE) {
    throw new ServiceError(
      `Inactive employee ${employee.name} cannot hold an active assignment.`,
      {
        statusCode: 400,
        code: "INACTIVE_EMPLOYEE",
        fieldErrors: { employeeId: "Employee must be active for active assignments." },
      },
    );
  }

  if (!brandProcess) {
    throw new ServiceError("Selected brand & process configuration does not exist.", {
      statusCode: 400,
      code: "INVALID_BRAND_PROCESS",
      fieldErrors: { brandProcessId: "Selected brand & process does not exist." },
    });
  }
  if (
    input.status === AssignmentStatus.ACTIVE &&
    (!brandProcess.isActive ||
      !brandProcess.brand.isActive ||
      !brandProcess.process.isActive)
  ) {
    throw new ServiceError(
      `${brandProcess.brand.name} — ${brandProcess.process.name} is inactive and cannot accept active assignments.`,
      {
        statusCode: 400,
        code: "INACTIVE_BRAND_PROCESS",
        fieldErrors: {
          brandProcessId: "Brand, process, and brand-process link must all be active.",
        },
      },
    );
  }

  // Only ENDED assignments are exempt from active/paused overlap checks
  if (input.status === AssignmentStatus.ENDED) {
    return;
  }

  const existingAssignments = await tx.employeeAssignment.findMany({
    where: {
      employeeId: input.employeeId,
      id: excludeId ? { not: excludeId } : undefined,
      status: { not: AssignmentStatus.ENDED },
    },
    include: {
      brandProcess: {
        include: {
          brand: { select: { name: true } },
          process: { select: { name: true } },
        },
      },
    },
  });

  // 1. Prevent duplicate overlapping assignment on the exact same BrandProcess
  const duplicateSameTarget = existingAssignments.find(
    (other) =>
      other.brandProcessId === input.brandProcessId &&
      datesOverlap(
        input.effectiveFrom,
        input.effectiveTo,
        other.effectiveFrom,
        other.effectiveTo,
      ),
  );

  if (duplicateSameTarget) {
    throw new ServiceError(
      `${employee.name} already has a ${duplicateSameTarget.status.toLowerCase()} assignment for ${brandProcess.brand.name} — ${brandProcess.process.name} during overlapping dates.`,
      {
        statusCode: 409,
        code: "DUPLICATE_ASSIGNMENT",
        fieldErrors: {
          brandProcessId:
            "Employee already has an overlapping assignment on this brand & process.",
        },
      },
    );
  }

  // 2. Enforce <= 100% total active allocation across overlapping effective dates
  if (input.status === AssignmentStatus.ACTIVE) {
    const overlappingActiveSum = existingAssignments
      .filter(
        (other) =>
          other.status === AssignmentStatus.ACTIVE &&
          datesOverlap(
            input.effectiveFrom,
            input.effectiveTo,
            other.effectiveFrom,
            other.effectiveTo,
          ),
      )
      .reduce((sum, other) => sum + other.allocationPercentage, 0);

    if (overlappingActiveSum + input.allocationPercentage > 100) {
      throw new ServiceError(
        `${employee.name} already has ${overlappingActiveSum}% active allocation during this period. Adding ${input.allocationPercentage}% would exceed 100%.`,
        {
          statusCode: 409,
          code: "ALLOCATION_EXCEEDED",
          fieldErrors: {
            allocationPercentage: `Exceeds remaining capacity (${Math.max(0, 100 - overlappingActiveSum)}% available in this date window).`,
          },
        },
      );
    }
  }
}

export async function listAssignments(params: {
  search?: string;
  status?: string;
  role?: string;
  brandId?: string;
  processId?: string;
  employeeId?: string;
  pagination: PaginationParams;
}): Promise<AssignmentListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.EmployeeAssignmentWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { employee: { name: { contains: search, mode: "insensitive" } } },
      { employee: { employeeCode: { contains: search, mode: "insensitive" } } },
      { brandProcess: { brand: { name: { contains: search, mode: "insensitive" } } } },
      { brandProcess: { process: { name: { contains: search, mode: "insensitive" } } } },
    ];
  }

  if (
    params.status &&
    params.status !== "all" &&
    Object.values(AssignmentStatus).includes(params.status as AssignmentStatus)
  ) {
    where.status = params.status as AssignmentStatus;
  }

  if (
    params.role &&
    params.role !== "all" &&
    Object.values(AssignmentRole).includes(params.role as AssignmentRole)
  ) {
    where.role = params.role as AssignmentRole;
  }

  if (params.employeeId && params.employeeId !== "all") {
    where.employeeId = params.employeeId;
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

  const [total, records, employees, brandProcesses, brands, processes] =
    await Promise.all([
      prisma.employeeAssignment.count({ where }),
      prisma.employeeAssignment.findMany({
        where,
        include: assignmentInclude,
        orderBy: [
          { status: "asc" },
          { effectiveFrom: "desc" },
          { employee: { name: "asc" } },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.employee.findMany({
        select: { id: true, employeeCode: true, name: true, isActive: true },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      prisma.brandProcess.findMany({
        include: {
          brand: { select: { id: true, name: true, isActive: true } },
          process: { select: { id: true, name: true, isActive: true } },
        },
        orderBy: [{ brand: { name: "asc" } }, { process: { name: "asc" } }],
      }),
      prisma.brand.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.process.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

  return {
    items: records.map(serializeAssignment),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    employees,
    brandProcesses: brandProcesses.map((bp) => ({
      id: bp.id,
      brandId: bp.brand.id,
      brandName: bp.brand.name,
      processId: bp.process.id,
      processName: bp.process.name,
      staffingMode: bp.staffingMode,
      isActive: bp.isActive && bp.brand.isActive && bp.process.isActive,
    })),
    brands,
    processes,
  };
}

export async function createAssignment(raw: unknown): Promise<AssignmentDTO> {
  const prisma = getPrismaClient();
  const input = validateAssignmentPayload(raw);

  const created = await prisma.$transaction(async (tx) => {
    await assertAssignmentIntegrity(tx, input);

    return tx.employeeAssignment.create({
      data: input,
      include: assignmentInclude,
    });
  });

  return serializeAssignment(created);
}

export async function updateAssignment(
  id: string,
  raw: unknown,
): Promise<AssignmentDTO> {
  const prisma = getPrismaClient();
  const input = validateAssignmentPayload(raw);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.employeeAssignment.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw new ServiceError("Assignment not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (
      existing.status === AssignmentStatus.ENDED &&
      input.status !== AssignmentStatus.ENDED
    ) {
      throw new ServiceError(
        "Ended assignments are historical records and cannot be reopened. Create a new assignment instead.",
        {
          statusCode: 409,
          code: "ENDED_IMMUTABLE",
          fieldErrors: {
            status: "Ended assignments cannot be changed back to Active or Paused.",
          },
        },
      );
    }

    await assertAssignmentIntegrity(tx, input, id);

    return tx.employeeAssignment.update({
      where: { id },
      data: input,
      include: assignmentInclude,
    });
  });

  return serializeAssignment(updated);
}

export async function transitionAssignmentStatus(
  id: string,
  targetStatus: AssignmentStatus,
): Promise<AssignmentDTO> {
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.employeeAssignment.findUnique({
      where: { id },
      include: assignmentInclude,
    });
    if (!existing) {
      throw new ServiceError("Assignment not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (existing.status === AssignmentStatus.ENDED && targetStatus !== AssignmentStatus.ENDED) {
      throw new ServiceError(
        "Ended assignments are historical records and cannot be reopened. Create a new assignment instead.",
        { statusCode: 409, code: "ENDED_IMMUTABLE" },
      );
    }

    const effectiveTo =
      targetStatus === AssignmentStatus.ENDED && !existing.effectiveTo
        ? new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z")
        : existing.effectiveTo;

    if (effectiveTo && effectiveTo < existing.effectiveFrom) {
      throw new ServiceError(
        "Cannot end assignment prior to its effective start date.",
        { statusCode: 400, code: "INVALID_END_DATE" },
      );
    }

    await assertAssignmentIntegrity(
      tx,
      {
        employeeId: existing.employeeId,
        brandProcessId: existing.brandProcessId,
        status: targetStatus,
        allocationPercentage: existing.allocationPercentage,
        effectiveFrom: existing.effectiveFrom,
        effectiveTo,
      },
      id,
    );

    return tx.employeeAssignment.update({
      where: { id },
      data: {
        status: targetStatus,
        effectiveTo,
      },
      include: assignmentInclude,
    });
  });

  return serializeAssignment(updated);
}

export async function deleteAssignment(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.employeeAssignment.findUnique({
    where: { id },
    include: { _count: { select: { rosterEntries: true } } },
  });

  if (!existing) {
    throw new ServiceError("Assignment not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  if (existing._count.rosterEntries > 0) {
    throw new ServiceError(
      `Cannot delete assignment because it is referenced by ${existing._count.rosterEntries} historical roster entry record(s). End the assignment instead.`,
      { statusCode: 409, code: "HISTORICAL_DEPENDENCY" },
    );
  }

  await prisma.employeeAssignment.delete({ where: { id } });
}
