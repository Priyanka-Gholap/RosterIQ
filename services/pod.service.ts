import { AssignmentStatus, type Prisma } from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import type { PaginatedResult, PaginationParams } from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import { validatePodPayload } from "@/lib/validators/management";

export interface PodMemberDTO {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  isActive: boolean;
  isLead: boolean;
  activeAssignmentCount: number;
}

export interface PodDTO {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  lead: {
    id: string;
    employeeCode: string;
    name: string;
    designation: string;
    isActive: boolean;
  } | null;
  memberCount: number;
  members: PodMemberDTO[];
  canDelete: boolean;
}

export interface PodEmployeeOptionDTO {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  isActive: boolean;
  podId: string | null;
  podName: string | null;
  leadsPodId: string | null;
  leadsPodName: string | null;
}

export interface PodListResponse extends PaginatedResult<PodDTO> {
  employees: PodEmployeeOptionDTO[];
}

const podInclude = {
  lead: {
    select: {
      id: true,
      employeeCode: true,
      name: true,
      designation: true,
      isActive: true,
    },
  },
  members: {
    include: {
      _count: {
        select: {
          assignments: {
            where: { status: AssignmentStatus.ACTIVE },
          },
        },
      },
    },
    orderBy: [{ isActive: "desc" as const }, { name: "asc" as const }],
  },
} satisfies Prisma.PodInclude;

type PodRecord = Prisma.PodGetPayload<{ include: typeof podInclude }>;

function serializePod(record: PodRecord): PodDTO {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    description: record.description,
    isActive: record.isActive,
    lead: record.lead,
    memberCount: record.members.length,
    members: record.members.map((m) => ({
      id: m.id,
      employeeCode: m.employeeCode,
      name: m.name,
      email: m.email,
      designation: m.designation,
      isActive: m.isActive,
      isLead: record.leadId === m.id,
      activeAssignmentCount: m._count.assignments,
    })),
    canDelete: record.members.length === 0 && !record.leadId,
  };
}

export async function listPods(params: {
  search?: string;
  status?: string;
  pagination: PaginationParams;
}): Promise<PodListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.PodWhereInput = {};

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

  const [total, records, employeeRows] = await Promise.all([
    prisma.pod.count({ where }),
    prisma.pod.findMany({
      where,
      include: podInclude,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.employee.findMany({
      select: {
        id: true,
        employeeCode: true,
        name: true,
        designation: true,
        isActive: true,
        podId: true,
        pod: { select: { name: true } },
        ledPods: { select: { id: true, name: true }, take: 1 },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
  ]);

  const employees: PodEmployeeOptionDTO[] = employeeRows.map((emp) => ({
    id: emp.id,
    employeeCode: emp.employeeCode,
    name: emp.name,
    designation: emp.designation,
    isActive: emp.isActive,
    podId: emp.podId,
    podName: emp.pod?.name ?? null,
    leadsPodId: emp.ledPods[0]?.id ?? null,
    leadsPodName: emp.ledPods[0]?.name ?? null,
  }));

  return {
    items: records.map(serializePod),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    employees,
  };
}

async function assertUniquePodFields(
  name: string,
  code: string | null,
  excludeId?: string,
) {
  const prisma = getPrismaClient();
  const orConditions: Prisma.PodWhereInput[] = [
    { name: { equals: name, mode: "insensitive" } },
  ];
  if (code) {
    orConditions.push({ code: { equals: code, mode: "insensitive" } });
  }

  const existing = await prisma.pod.findFirst({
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
      fieldErrors.name = "A pod with this name already exists.";
    }
    if (code && existing.code?.toLowerCase() === code.toLowerCase()) {
      fieldErrors.code = "A pod with this code already exists.";
    }
    throw new ServiceError(
      Object.values(fieldErrors)[0] ?? "Duplicate pod.",
      {
        statusCode: 409,
        code: "DUPLICATE_POD",
        fieldErrors,
      },
    );
  }
}

async function validateLeadEligibility(
  tx: Prisma.TransactionClient,
  leadId: string,
  targetPodId?: string,
) {
  const candidate = await tx.employee.findUnique({
    where: { id: leadId },
    include: {
      ledPods: { select: { id: true, name: true } },
    },
  });

  if (!candidate) {
    throw new ServiceError("Selected pod lead employee does not exist.", {
      statusCode: 400,
      code: "INVALID_LEAD",
      fieldErrors: { leadId: "Selected pod lead does not exist." },
    });
  }

  if (!candidate.isActive) {
    throw new ServiceError(
      `Inactive employee ${candidate.name} cannot be assigned as a pod lead.`,
      {
        statusCode: 400,
        code: "INACTIVE_LEAD",
        fieldErrors: { leadId: "Pod lead must be an active employee." },
      },
    );
  }

  const otherLedPod = candidate.ledPods.find((p) => p.id !== targetPodId);
  if (otherLedPod) {
    throw new ServiceError(
      `${candidate.name} is already the pod lead for ${otherLedPod.name}. Reassign that pod's lead before moving them.`,
      {
        statusCode: 409,
        code: "LEAD_ALREADY_ASSIGNED",
        fieldErrors: {
          leadId: `${candidate.name} already leads ${otherLedPod.name}.`,
        },
      },
    );
  }
}

export async function createPod(raw: unknown): Promise<PodDTO> {
  const prisma = getPrismaClient();
  const input = validatePodPayload(raw);

  await assertUniquePodFields(input.name, input.code);

  const created = await prisma.$transaction(async (tx) => {
    if (input.leadId) {
      await validateLeadEligibility(tx, input.leadId);
    }

    const pod = await tx.pod.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive,
        leadId: input.leadId,
      },
    });

    // Ensure the pod lead is also a member of the pod
    if (input.leadId) {
      await tx.employee.update({
        where: { id: input.leadId },
        data: { podId: pod.id },
      });
    }

    return tx.pod.findUniqueOrThrow({
      where: { id: pod.id },
      include: podInclude,
    });
  });

  return serializePod(created);
}

export async function updatePod(id: string, raw: unknown): Promise<PodDTO> {
  const prisma = getPrismaClient();
  const input = validatePodPayload(raw);

  const existing = await prisma.pod.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new ServiceError("Pod not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  await assertUniquePodFields(input.name, input.code, id);

  const updated = await prisma.$transaction(async (tx) => {
    if (input.leadId) {
      await validateLeadEligibility(tx, input.leadId, id);
    }

    if (input.memberIds !== undefined) {
      if (input.leadId && !input.memberIds.includes(input.leadId)) {
        throw new ServiceError(
          "The pod lead must remain a member of the pod.",
          {
            statusCode: 409,
            code: "LEAD_MUST_BE_MEMBER",
            fieldErrors: {
              memberIds: "The selected pod lead cannot be removed from pod membership.",
            },
          },
        );
      }

      // Check that no member being assigned is currently leading another pod
      if (input.memberIds.length > 0) {
        const conflictingLeads = await tx.employee.findMany({
          where: {
            id: { in: input.memberIds },
            ledPods: { some: { id: { not: id } } },
          },
          select: { name: true, ledPods: { select: { name: true } } },
        });
        if (conflictingLeads.length > 0) {
          throw new ServiceError(
            `${conflictingLeads[0].name} leads ${conflictingLeads[0].ledPods[0].name} and cannot be reassigned to this pod until their lead role is transferred.`,
            { statusCode: 409, code: "MEMBER_LEADS_OTHER_POD" },
          );
        }
      }

      // Clear members removed from this pod, then assign the updated member list
      await tx.employee.updateMany({
        where: {
          podId: id,
          id: { notIn: input.memberIds },
        },
        data: { podId: null },
      });

      if (input.memberIds.length > 0) {
        await tx.employee.updateMany({
          where: { id: { in: input.memberIds } },
          data: { podId: id },
        });
      }
    }

    await tx.pod.update({
      where: { id },
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive,
        leadId: input.leadId,
      },
    });

    if (input.leadId) {
      await tx.employee.update({
        where: { id: input.leadId },
        data: { podId: id },
      });
    }

    return tx.pod.findUniqueOrThrow({
      where: { id },
      include: podInclude,
    });
  });

  return serializePod(updated);
}

export async function assignPodLead(
  id: string,
  leadId: string | null,
): Promise<PodDTO> {
  const prisma = getPrismaClient();
  const existing = await prisma.pod.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new ServiceError("Pod not found.", { statusCode: 404, code: "NOT_FOUND" });
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (leadId) {
      await validateLeadEligibility(tx, leadId, id);
      await tx.employee.update({
        where: { id: leadId },
        data: { podId: id },
      });
    }

    return tx.pod.update({
      where: { id },
      data: { leadId },
      include: podInclude,
    });
  });

  return serializePod(updated);
}
