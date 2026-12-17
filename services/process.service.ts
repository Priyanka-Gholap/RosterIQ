import { AssignmentStatus, StaffingMode, type Prisma } from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import type { PaginatedResult, PaginationParams } from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import { validateProcessPayload } from "@/lib/validators/management";

export interface ProcessBrandLinkDTO {
  brandProcessId: string;
  brandId: string;
  brandName: string;
  brandCode: string | null;
  brandIsActive: boolean;
  staffingMode: StaffingMode;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number | null;
  isActive: boolean;
  activeAssignedCount: number;
}

export interface ProcessDTO {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  brandCount: number;
  totalMinHeadcount: number;
  totalActiveAssigned: number;
  brandLinks: ProcessBrandLinkDTO[];
  canDelete: boolean;
}

const processInclude = {
  brandProcesses: {
    include: {
      brand: {
        select: { id: true, name: true, code: true, isActive: true },
      },
      _count: {
        select: {
          assignments: {
            where: { status: AssignmentStatus.ACTIVE },
          },
        },
      },
    },
    orderBy: { brand: { name: "asc" as const } },
  },
  _count: {
    select: {
      brandProcesses: true,
      rosterEntries: true,
    },
  },
} satisfies Prisma.ProcessInclude;

type ProcessRecord = Prisma.ProcessGetPayload<{ include: typeof processInclude }>;

function serializeProcess(record: ProcessRecord): ProcessDTO {
  const brandLinks: ProcessBrandLinkDTO[] = record.brandProcesses.map((bp) => ({
    brandProcessId: bp.id,
    brandId: bp.brand.id,
    brandName: bp.brand.name,
    brandCode: bp.brand.code,
    brandIsActive: bp.brand.isActive,
    staffingMode: bp.staffingMode,
    timezone: bp.timezone,
    minHeadcount: bp.minHeadcount,
    maxHeadcount: bp.maxHeadcount,
    isActive: bp.isActive,
    activeAssignedCount: bp._count.assignments,
  }));

  const totalMinHeadcount = brandLinks
    .filter((b) => b.isActive)
    .reduce((sum, b) => sum + b.minHeadcount, 0);

  const totalActiveAssigned = brandLinks.reduce(
    (sum, b) => sum + b.activeAssignedCount,
    0,
  );

  const dependencyCount =
    record._count.brandProcesses + record._count.rosterEntries;

  return {
    id: record.id,
    code: record.code,
    name: record.name,
    description: record.description,
    isActive: record.isActive,
    brandCount: brandLinks.length,
    totalMinHeadcount,
    totalActiveAssigned,
    brandLinks,
    canDelete: dependencyCount === 0,
  };
}

export async function listProcesses(params: {
  search?: string;
  status?: string;
  pagination: PaginationParams;
}): Promise<PaginatedResult<ProcessDTO>> {
  const prisma = getPrismaClient();
  const where: Prisma.ProcessWhereInput = {};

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

  const { page, pageSize } = params.pagination;

  const [total, records] = await Promise.all([
    prisma.process.count({ where }),
    prisma.process.findMany({
      where,
      include: processInclude,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: records.map(serializeProcess),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

async function assertUniqueProcessFields(
  name: string,
  code: string | null,
  excludeId?: string,
) {
  const prisma = getPrismaClient();
  const orConditions: Prisma.ProcessWhereInput[] = [
    { name: { equals: name, mode: "insensitive" } },
  ];
  if (code) {
    orConditions.push({ code: { equals: code, mode: "insensitive" } });
  }

  const existing = await prisma.process.findFirst({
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
      fieldErrors.name = "A process with this name already exists.";
    }
    if (code && existing.code?.toLowerCase() === code.toLowerCase()) {
      fieldErrors.code = "A process with this code already exists.";
    }
    throw new ServiceError(
      Object.values(fieldErrors)[0] ?? "Duplicate process.",
      {
        statusCode: 409,
        code: "DUPLICATE_PROCESS",
        fieldErrors,
      },
    );
  }
}

export async function createProcess(raw: unknown): Promise<ProcessDTO> {
  const prisma = getPrismaClient();
  const input = validateProcessPayload(raw);

  await assertUniqueProcessFields(input.name, input.code);

  const created = await prisma.process.create({
    data: input,
    include: processInclude,
  });

  return serializeProcess(created);
}

export async function updateProcess(id: string, raw: unknown): Promise<ProcessDTO> {
  const prisma = getPrismaClient();
  const input = validateProcessPayload(raw);

  const existing = await prisma.process.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new ServiceError("Process not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  await assertUniqueProcessFields(input.name, input.code, id);

  const updated = await prisma.process.update({
    where: { id },
    data: input,
    include: processInclude,
  });

  return serializeProcess(updated);
}

export async function setProcessActiveStatus(
  id: string,
  isActive: boolean,
): Promise<ProcessDTO> {
  const prisma = getPrismaClient();
  const existing = await prisma.process.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new ServiceError("Process not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  const updated = await prisma.process.update({
    where: { id },
    data: { isActive },
    include: processInclude,
  });

  return serializeProcess(updated);
}

export async function deleteProcess(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.process.findUnique({
    where: { id },
    include: processInclude,
  });
  if (!existing) {
    throw new ServiceError("Process not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  const dto = serializeProcess(existing);
  if (!dto.canDelete) {
    throw new ServiceError(
      `Cannot delete ${existing.name} because it is referenced by brand configurations or roster history. Deactivate the process instead.`,
      { statusCode: 409, code: "HISTORICAL_DEPENDENCY" },
    );
  }

  await prisma.process.delete({ where: { id } });
}
