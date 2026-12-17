import { AssignmentStatus, EmploymentType, type Prisma } from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import { toIsoDateString, type PaginatedResult, type PaginationParams } from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import { validateEmployeePayload } from "@/lib/validators/management";

export interface EmployeeAssignmentItemDTO {
  id: string;
  brandProcessId: string;
  brandId: string;
  brandName: string;
  processId: string;
  processName: string;
  staffingMode: string;
  role: string;
  status: string;
  allocationPercentage: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
}

export interface EmployeeDTO {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  isActive: boolean;
  designation: string;
  employmentType: EmploymentType;
  joiningDate: string | null;
  exitDate: string | null;
  timezone: string;
  weeklyCapacityHours: number;
  notes: string | null;
  pod: {
    id: string;
    name: string;
    code: string | null;
  } | null;
  ledPods: Array<{
    id: string;
    name: string;
  }>;
  activeAllocationPercentage: number;
  assignmentCount: number;
  assignments: EmployeeAssignmentItemDTO[];
  dependencyCount: number;
  canDelete: boolean;
}

export interface EmployeeListResponse extends PaginatedResult<EmployeeDTO> {
  pods: Array<{ id: string; name: string }>;
}

const employeeInclude = {
  pod: {
    select: { id: true, name: true, code: true },
  },
  ledPods: {
    select: { id: true, name: true },
  },
  assignments: {
    include: {
      brandProcess: {
        include: {
          brand: { select: { id: true, name: true } },
          process: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ status: "asc" as const }, { effectiveFrom: "desc" as const }],
  },
  _count: {
    select: {
      assignments: true,
      weeklyOffPatterns: true,
      leaveRequests: true,
      reviewedLeaves: true,
      compOffs: true,
      approvedCompOffs: true,
      rosterEntries: true,
      createdRosters: true,
      approvedRosters: true,
      publishedRosters: true,
      rosterChangeLogs: true,
      ledPods: true,
    },
  },
} satisfies Prisma.EmployeeInclude;

type EmployeeRecord = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

function serializeEmployee(record: EmployeeRecord): EmployeeDTO {
  const dependencyCount =
    record._count.assignments +
    record._count.weeklyOffPatterns +
    record._count.leaveRequests +
    record._count.reviewedLeaves +
    record._count.compOffs +
    record._count.approvedCompOffs +
    record._count.rosterEntries +
    record._count.createdRosters +
    record._count.approvedRosters +
    record._count.publishedRosters +
    record._count.rosterChangeLogs +
    record._count.ledPods;

  const activeAllocationPercentage = record.assignments
    .filter((a) => a.status === AssignmentStatus.ACTIVE)
    .reduce((sum, a) => sum + a.allocationPercentage, 0);

  return {
    id: record.id,
    employeeCode: record.employeeCode,
    name: record.name,
    email: record.email,
    isActive: record.isActive,
    designation: record.designation,
    employmentType: record.employmentType,
    joiningDate: toIsoDateString(record.joiningDate),
    exitDate: toIsoDateString(record.exitDate),
    timezone: record.timezone,
    weeklyCapacityHours: Number(record.weeklyCapacityHours),
    notes: record.notes,
    pod: record.pod,
    ledPods: record.ledPods,
    activeAllocationPercentage,
    assignmentCount: record.assignments.length,
    assignments: record.assignments.map((asgn) => ({
      id: asgn.id,
      brandProcessId: asgn.brandProcessId,
      brandId: asgn.brandProcess.brand.id,
      brandName: asgn.brandProcess.brand.name,
      processId: asgn.brandProcess.process.id,
      processName: asgn.brandProcess.process.name,
      staffingMode: asgn.brandProcess.staffingMode,
      role: asgn.role,
      status: asgn.status,
      allocationPercentage: asgn.allocationPercentage,
      effectiveFrom: toIsoDateString(asgn.effectiveFrom) ?? "",
      effectiveTo: toIsoDateString(asgn.effectiveTo),
      notes: asgn.notes,
    })),
    dependencyCount,
    canDelete: dependencyCount === 0,
  };
}

export async function listEmployees(params: {
  search?: string;
  status?: string;
  podId?: string;
  employmentType?: string;
  pagination: PaginationParams;
}): Promise<EmployeeListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.EmployeeWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { employeeCode: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { designation: { contains: search, mode: "insensitive" } },
    ];
  }

  if (params.status === "active") {
    where.isActive = true;
  } else if (params.status === "inactive") {
    where.isActive = false;
  }

  if (params.podId === "unassigned") {
    where.podId = null;
  } else if (params.podId && params.podId !== "all") {
    where.podId = params.podId;
  }

  if (
    params.employmentType &&
    params.employmentType !== "all" &&
    Object.values(EmploymentType).includes(params.employmentType as EmploymentType)
  ) {
    where.employmentType = params.employmentType as EmploymentType;
  }

  const { page, pageSize } = params.pagination;

  const [total, records, pods] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.employee.findMany({
      where,
      include: employeeInclude,
      orderBy: [{ isActive: "desc" }, { employeeCode: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.pod.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    items: records.map(serializeEmployee),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    pods,
  };
}

export async function getEmployeeById(id: string): Promise<EmployeeDTO> {
  const prisma = getPrismaClient();
  const record = await prisma.employee.findUnique({
    where: { id },
    include: employeeInclude,
  });
  if (!record) {
    throw new ServiceError("Employee not found.", { statusCode: 404, code: "NOT_FOUND" });
  }
  return serializeEmployee(record);
}

async function assertUniqueEmployeeFields(
  employeeCode: string,
  email: string,
  excludeId?: string,
) {
  const prisma = getPrismaClient();
  const existing = await prisma.employee.findFirst({
    where: {
      AND: [
        excludeId ? { id: { not: excludeId } } : {},
        {
          OR: [
            { employeeCode: { equals: employeeCode, mode: "insensitive" } },
            { email: { equals: email, mode: "insensitive" } },
          ],
        },
      ],
    },
    select: { id: true, employeeCode: true, email: true },
  });

  if (existing) {
    const fieldErrors: Record<string, string> = {};
    if (existing.employeeCode.toLowerCase() === employeeCode.toLowerCase()) {
      fieldErrors.employeeCode = "An employee with this Employee ID already exists.";
    }
    if (existing.email.toLowerCase() === email.toLowerCase()) {
      fieldErrors.email = "An employee with this email already exists.";
    }
    throw new ServiceError(
      Object.values(fieldErrors)[0] ?? "Duplicate employee identifier.",
      {
        statusCode: 409,
        code: "DUPLICATE_EMPLOYEE",
        fieldErrors,
      },
    );
  }
}

export async function createEmployee(raw: unknown): Promise<EmployeeDTO> {
  const prisma = getPrismaClient();
  const input = validateEmployeePayload(raw);

  await assertUniqueEmployeeFields(input.employeeCode, input.email);

  if (input.podId) {
    const pod = await prisma.pod.findUnique({
      where: { id: input.podId },
      select: { id: true, isActive: true },
    });
    if (!pod) {
      throw new ServiceError("Selected pod does not exist.", {
        statusCode: 400,
        code: "INVALID_POD",
        fieldErrors: { podId: "Selected pod does not exist." },
      });
    }
  }

  const created = await prisma.employee.create({
    data: input,
    include: employeeInclude,
  });

  return serializeEmployee(created);
}

export async function updateEmployee(id: string, raw: unknown): Promise<EmployeeDTO> {
  const prisma = getPrismaClient();
  const input = validateEmployeePayload(raw);

  const existing = await prisma.employee.findUnique({
    where: { id },
    include: {
      ledPods: { select: { id: true, name: true, isActive: true } },
    },
  });
  if (!existing) {
    throw new ServiceError("Employee not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  await assertUniqueEmployeeFields(input.employeeCode, input.email, id);

  if (input.podId) {
    const pod = await prisma.pod.findUnique({
      where: { id: input.podId },
      select: { id: true },
    });
    if (!pod) {
      throw new ServiceError("Selected pod does not exist.", {
        statusCode: 400,
        code: "INVALID_POD",
        fieldErrors: { podId: "Selected pod does not exist." },
      });
    }
  }

  // Prevent invalid pod lead / membership drift
  if (!input.isActive && existing.ledPods.some((p) => p.isActive)) {
    throw new ServiceError(
      `Cannot deactivate ${existing.name} while they lead an active pod (${existing.ledPods[0].name}). Reassign the pod lead first.`,
      { statusCode: 409, code: "ACTIVE_POD_LEAD" },
    );
  }

  if (
    existing.ledPods.length > 0 &&
    existing.ledPods.some((pod) => pod.id !== input.podId)
  ) {
    throw new ServiceError(
      `${existing.name} is currently the lead of ${existing.ledPods[0].name}. Reassign that pod's lead before moving them to another pod or unassigning their pod.`,
      {
        statusCode: 409,
        code: "POD_LEAD_MEMBERSHIP_CONFLICT",
        fieldErrors: {
          podId: "Reassign the led pod before changing this employee's pod.",
        },
      },
    );
  }

  const updated = await prisma.employee.update({
    where: { id },
    data: input,
    include: employeeInclude,
  });

  return serializeEmployee(updated);
}

export async function setEmployeeActiveStatus(
  id: string,
  isActive: boolean,
): Promise<EmployeeDTO> {
  const prisma = getPrismaClient();
  const existing = await prisma.employee.findUnique({
    where: { id },
    include: {
      ledPods: { select: { id: true, name: true, isActive: true } },
    },
  });
  if (!existing) {
    throw new ServiceError("Employee not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  if (!isActive && existing.ledPods.some((p) => p.isActive)) {
    throw new ServiceError(
      `Cannot deactivate ${existing.name} while they lead ${existing.ledPods[0].name}. Reassign the pod lead first.`,
      { statusCode: 409, code: "ACTIVE_POD_LEAD" },
    );
  }

  const updated = await prisma.employee.update({
    where: { id },
    data: { isActive },
    include: employeeInclude,
  });

  return serializeEmployee(updated);
}

export async function deleteEmployee(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.employee.findUnique({
    where: { id },
    include: employeeInclude,
  });
  if (!existing) {
    throw new ServiceError("Employee not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  const dto = serializeEmployee(existing);
  if (!dto.canDelete) {
    throw new ServiceError(
      `Cannot delete ${existing.name} because they have ${dto.dependencyCount} linked assignment, pod-lead, or historical record(s). Deactivate the employee instead.`,
      { statusCode: 409, code: "HISTORICAL_DEPENDENCY" },
    );
  }

  await prisma.employee.delete({ where: { id } });
}
