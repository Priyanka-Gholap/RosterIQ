import {
  CompOffStatus,
  LeaveType,
  RequestStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import {
  toIsoDateString,
  type PaginatedResult,
  type PaginationParams,
} from "@/lib/pagination";
import { getPrismaClient } from "@/lib/prisma";
import {
  findOverlappingRange,
  validateLeaveCreatePayload,
  validateLeaveReviewPayload,
} from "@/lib/validators/governance";

export interface LeaveRequestDTO {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  leaveType: LeaveType;
  status: RequestStatus;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  totalDays: number;
  reason: string;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  linkedCompOff: {
    id: string;
    earnedDate: string;
    status: CompOffStatus;
    availableFrom: string;
    expiresAt: string | null;
  } | null;
  createdAt: string;
}

export interface LeaveListResponse extends PaginatedResult<LeaveRequestDTO> {
  employees: Array<{
    id: string;
    employeeCode: string;
    name: string;
    isActive: boolean;
  }>;
  availableCompOffs: Array<{
    id: string;
    employeeId: string;
    earnedDate: string;
    availableFrom: string;
    expiresAt: string | null;
  }>;
}

const leaveInclude = {
  employee: {
    select: { id: true, employeeCode: true, name: true },
  },
  reviewedBy: {
    select: { id: true, employeeCode: true, name: true },
  },
  compOff: {
    select: { id: true, earnedDate: true, status: true, availableFrom: true, expiresAt: true },
  },
} satisfies Prisma.LeaveRequestInclude;

type LeaveRecord = Prisma.LeaveRequestGetPayload<{ include: typeof leaveInclude }>;

function serializeLeave(record: LeaveRecord): LeaveRequestDTO {
  return {
    id: record.id,
    employeeId: record.employeeId,
    employeeCode: record.employee.employeeCode,
    employeeName: record.employee.name,
    leaveType: record.leaveType,
    status: record.status,
    startDate: toIsoDateString(record.startDate) ?? "",
    endDate: toIsoDateString(record.endDate) ?? "",
    isHalfDay: record.isHalfDay,
    totalDays: Number(record.totalDays),
    reason: record.reason,
    reviewedById: record.reviewedById,
    reviewedByName: record.reviewedBy
      ? `${record.reviewedBy.employeeCode} — ${record.reviewedBy.name}`
      : null,
    reviewedAt: record.reviewedAt ? record.reviewedAt.toISOString() : null,
    reviewNotes: record.reviewNotes,
    linkedCompOff: record.compOff
      ? {
          id: record.compOff.id,
          earnedDate: toIsoDateString(record.compOff.earnedDate) ?? "",
          status: record.compOff.status,
          availableFrom: toIsoDateString(record.compOff.availableFrom) ?? "",
          expiresAt: toIsoDateString(record.compOff.expiresAt),
        }
      : null,
    createdAt: record.createdAt.toISOString(),
  };
}

async function assertNoOverlappingLeave(
  tx: Prisma.TransactionClient,
  employeeId: string,
  startDate: Date,
  endDate: Date,
  excludeId?: string,
) {
  const existing = await tx.leaveRequest.findMany({
    where: {
      employeeId,
      id: excludeId ? { not: excludeId } : undefined,
      status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
    },
    select: { id: true, startDate: true, endDate: true, status: true },
  });

  const conflict = findOverlappingRange(startDate, endDate, existing);

  if (conflict) {
    throw new ServiceError(
      `Employee already has a ${conflict.status.toLowerCase()} leave request from ${toIsoDateString(conflict.startDate)} to ${toIsoDateString(conflict.endDate)} overlapping these dates.`,
      {
        statusCode: 409,
        code: "OVERLAPPING_LEAVE_REQUEST",
        fieldErrors: {
          startDate: "Overlaps an existing pending or approved leave request.",
        },
      },
    );
  }
}

async function assertCompOffAvailableForLeave(
  tx: Prisma.TransactionClient,
  compOffId: string,
  employeeId: string,
  startDate: Date,
  endDate: Date,
) {
  const compOff = await tx.compOff.findUnique({ where: { id: compOffId } });
  if (!compOff || compOff.employeeId !== employeeId) {
    throw new ServiceError("Selected comp-off credit does not belong to this employee.", {
      statusCode: 400,
      code: "INVALID_COMPOFF",
      fieldErrors: { compOffId: "Choose a comp-off credit for the selected employee." },
    });
  }
  if (compOff.status !== CompOffStatus.AVAILABLE || compOff.usedLeaveRequestId) {
    throw new ServiceError("Selected comp-off credit is not available.", {
      statusCode: 409,
      code: "COMPOFF_UNAVAILABLE",
      fieldErrors: { compOffId: "Comp-off credit is no longer available." },
    });
  }
  if (startDate < compOff.availableFrom) {
    throw new ServiceError(
      `Leave start date cannot precede comp-off available-from date (${toIsoDateString(compOff.availableFrom)}).`,
      {
        statusCode: 400,
        code: "COMPOFF_NOT_YET_AVAILABLE",
        fieldErrors: { startDate: "Precedes comp-off availability date." },
      },
    );
  }
  if (compOff.expiresAt && endDate > compOff.expiresAt) {
    throw new ServiceError(
      `Leave end date exceeds comp-off expiry date (${toIsoDateString(compOff.expiresAt)}).`,
      {
        statusCode: 400,
        code: "COMPOFF_EXPIRED",
        fieldErrors: { endDate: "Exceeds comp-off expiry date." },
      },
    );
  }
}

async function releaseLinkedCompOffIfAny(
  tx: Prisma.TransactionClient,
  leaveRequestId: string,
) {
  const linked = await tx.compOff.findUnique({
    where: { usedLeaveRequestId: leaveRequestId },
  });
  if (!linked) return;

  const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const nextStatus =
    linked.expiresAt && linked.expiresAt < todayUtc
      ? CompOffStatus.EXPIRED
      : CompOffStatus.AVAILABLE;

  await tx.compOff.update({
    where: { id: linked.id },
    data: {
      status: nextStatus,
      usedDate: null,
      usedLeaveRequestId: null,
    },
  });
}

export async function listLeaveRequests(params: {
  search?: string;
  employeeId?: string;
  status?: string;
  leaveType?: string;
  pagination: PaginationParams;
}): Promise<LeaveListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.LeaveRequestWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { reason: { contains: search, mode: "insensitive" } },
      { employee: { name: { contains: search, mode: "insensitive" } } },
      { employee: { employeeCode: { contains: search, mode: "insensitive" } } },
    ];
  }

  if (params.employeeId && params.employeeId !== "all") {
    where.employeeId = params.employeeId;
  }

  if (
    params.status &&
    params.status !== "all" &&
    Object.values(RequestStatus).includes(params.status as RequestStatus)
  ) {
    where.status = params.status as RequestStatus;
  }

  if (
    params.leaveType &&
    params.leaveType !== "all" &&
    Object.values(LeaveType).includes(params.leaveType as LeaveType)
  ) {
    where.leaveType = params.leaveType as LeaveType;
  }

  const { page, pageSize } = params.pagination;

  const [total, records, employees, compOffs] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.findMany({
      where,
      include: leaveInclude,
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.employee.findMany({
      select: { id: true, employeeCode: true, name: true, isActive: true },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.compOff.findMany({
      where: {
        status: CompOffStatus.AVAILABLE,
        usedLeaveRequestId: null,
      },
      select: {
        id: true,
        employeeId: true,
        earnedDate: true,
        availableFrom: true,
        expiresAt: true,
      },
      orderBy: { availableFrom: "asc" },
    }),
  ]);

  return {
    items: records.map(serializeLeave),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    employees,
    availableCompOffs: compOffs.map((c) => ({
      id: c.id,
      employeeId: c.employeeId,
      earnedDate: toIsoDateString(c.earnedDate) ?? "",
      availableFrom: toIsoDateString(c.availableFrom) ?? "",
      expiresAt: toIsoDateString(c.expiresAt),
    })),
  };
}

export async function createLeaveRequest(raw: unknown): Promise<LeaveRequestDTO> {
  const input = validateLeaveCreatePayload(raw);
  const prisma = getPrismaClient();

  const created = await prisma.$transaction(async (tx) => {
    const employee = await tx.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, name: true, isActive: true },
    });
    if (!employee) {
      throw new ServiceError("Selected employee does not exist.", {
        statusCode: 400,
        code: "INVALID_EMPLOYEE",
        fieldErrors: { employeeId: "Selected employee does not exist." },
      });
    }
    if (!employee.isActive) {
      throw new ServiceError(
        `Inactive employee ${employee.name} cannot submit new leave requests.`,
        {
          statusCode: 400,
          code: "INACTIVE_EMPLOYEE",
          fieldErrors: { employeeId: "Employee must be active." },
        },
      );
    }

    await assertNoOverlappingLeave(
      tx,
      input.employeeId,
      input.startDate,
      input.endDate,
    );

    if (input.compOffId) {
      await assertCompOffAvailableForLeave(
        tx,
        input.compOffId,
        input.employeeId,
        input.startDate,
        input.endDate,
      );
    }

    const leave = await tx.leaveRequest.create({
      data: {
        employeeId: input.employeeId,
        leaveType: input.leaveType,
        status: RequestStatus.PENDING,
        startDate: input.startDate,
        endDate: input.endDate,
        isHalfDay: input.isHalfDay,
        totalDays: input.totalDays,
        reason: input.reason,
      },
    });

    if (input.compOffId) {
      const reserved = await tx.compOff.updateMany({
        where: {
          id: input.compOffId,
          employeeId: input.employeeId,
          status: CompOffStatus.AVAILABLE,
          usedLeaveRequestId: null,
        },
        data: {
          status: CompOffStatus.USED,
          usedDate: input.startDate,
          usedLeaveRequestId: leave.id,
        },
      });
      if (reserved.count !== 1) {
        throw new ServiceError("Selected comp-off credit was used by another request.", {
          statusCode: 409,
          code: "COMPOFF_UNAVAILABLE",
          fieldErrors: { compOffId: "Comp-off credit is no longer available." },
        });
      }
    }

    return tx.leaveRequest.findUniqueOrThrow({
      where: { id: leave.id },
      include: leaveInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeLeave(created);
}

export async function updateLeaveRequest(
  id: string,
  raw: unknown,
): Promise<LeaveRequestDTO> {
  const input = validateLeaveCreatePayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.leaveRequest.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        employeeId: true,
        compOff: { select: { id: true } },
      },
    });
    if (!existing) {
      throw new ServiceError("Leave request not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (existing.status !== RequestStatus.PENDING) {
      throw new ServiceError(
        `Only PENDING leave requests can be edited (current status: ${existing.status}).`,
        { statusCode: 409, code: "LEAVE_NOT_EDITABLE" },
      );
    }

    await assertNoOverlappingLeave(
      tx,
      input.employeeId,
      input.startDate,
      input.endDate,
      id,
    );

    const existingCompOffId = existing.compOff?.id ?? null;
    if (input.compOffId && input.compOffId !== existingCompOffId) {
      await assertCompOffAvailableForLeave(
        tx,
        input.compOffId,
        input.employeeId,
        input.startDate,
        input.endDate,
      );
    } else if (input.compOffId && existingCompOffId === input.compOffId) {
      const linked = await tx.compOff.findUnique({ where: { id: input.compOffId } });
      if (
        !linked ||
        linked.employeeId !== input.employeeId ||
        linked.status !== CompOffStatus.USED ||
        linked.usedLeaveRequestId !== id ||
        linked.usedDate?.getTime() !== input.startDate.getTime() ||
        input.endDate.getTime() !== input.startDate.getTime()
      ) {
        throw new ServiceError(
          "The linked comp-off credit no longer matches this one-day leave request.",
          { statusCode: 409, code: "COMPOFF_LINK_MISMATCH" },
        );
      }
    }

    if (existingCompOffId && existingCompOffId !== input.compOffId) {
      await releaseLinkedCompOffIfAny(tx, id);
    }

    const updatedLeave = await tx.leaveRequest.update({
      where: { id },
      data: {
        employeeId: input.employeeId,
        leaveType: input.leaveType,
        startDate: input.startDate,
        endDate: input.endDate,
        isHalfDay: input.isHalfDay,
        totalDays: input.totalDays,
        reason: input.reason,
      },
      include: leaveInclude,
    });

    if (input.compOffId && input.compOffId !== existingCompOffId) {
      const reserved = await tx.compOff.updateMany({
        where: {
          id: input.compOffId,
          employeeId: input.employeeId,
          status: CompOffStatus.AVAILABLE,
          usedLeaveRequestId: null,
        },
        data: {
          status: CompOffStatus.USED,
          usedDate: input.startDate,
          usedLeaveRequestId: id,
        },
      });
      if (reserved.count !== 1) {
        throw new ServiceError("Selected comp-off credit was used by another request.", {
          statusCode: 409,
          code: "COMPOFF_UNAVAILABLE",
          fieldErrors: { compOffId: "Comp-off credit is no longer available." },
        });
      }
    }

    return updatedLeave;
  }, { isolationLevel: "Serializable" });

  return serializeLeave(updated);
}

export async function reviewLeaveRequest(
  id: string,
  raw: unknown,
): Promise<LeaveRequestDTO> {
  const input = validateLeaveReviewPayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.leaveRequest.findUnique({
      where: { id },
      select: { id: true, status: true, employeeId: true, startDate: true, endDate: true },
    });
    if (!existing) {
      throw new ServiceError("Leave request not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (input.status === RequestStatus.APPROVED) {
      await assertNoOverlappingLeave(
        tx,
        existing.employeeId,
        existing.startDate,
        existing.endDate,
        id,
      );
    }

    if (
      (input.status === RequestStatus.APPROVED ||
        input.status === RequestStatus.REJECTED) &&
      existing.status !== RequestStatus.PENDING
    ) {
      throw new ServiceError(
        `Only PENDING leave requests can be approved or rejected.`,
        { statusCode: 409, code: "INVALID_STATUS_TRANSITION" },
      );
    }

    if (
      input.status === RequestStatus.CANCELLED &&
      existing.status !== RequestStatus.PENDING &&
      existing.status !== RequestStatus.APPROVED
    ) {
      throw new ServiceError(
        `Only PENDING or APPROVED leave requests can be cancelled.`,
        { statusCode: 409, code: "INVALID_STATUS_TRANSITION" },
      );
    }

    if (input.reviewedById) {
      const reviewer = await tx.employee.findUnique({
        where: { id: input.reviewedById },
        select: { id: true, isActive: true },
      });
      if (!reviewer || !reviewer.isActive) {
        throw new ServiceError("Reviewer must be an active employee.", {
          statusCode: 400,
          code: "INVALID_REVIEWER",
          fieldErrors: { reviewedById: "Reviewer must be an active employee." },
        });
      }
    }

    if (
      input.status === RequestStatus.REJECTED ||
      input.status === RequestStatus.CANCELLED
    ) {
      await releaseLinkedCompOffIfAny(tx, id);
    }

    const isDecision =
      input.status === RequestStatus.APPROVED ||
      input.status === RequestStatus.REJECTED;

    return tx.leaveRequest.update({
      where: { id },
      data: {
        status: input.status,
        reviewedById: isDecision ? input.reviewedById : existing.status === RequestStatus.PENDING ? null : undefined,
        reviewedAt: isDecision ? new Date() : undefined,
        reviewNotes: input.reviewNotes,
      },
      include: leaveInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeLeave(updated);
}

export async function deleteLeaveRequest(id: string): Promise<void> {
  const prisma = getPrismaClient();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.leaveRequest.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw new ServiceError("Leave request not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (existing.status === RequestStatus.APPROVED) {
      throw new ServiceError(
        "Approved leave requests cannot be deleted. Cancel the leave request instead to preserve audit history.",
        { statusCode: 409, code: "APPROVED_IMMUTABLE" },
      );
    }

    await releaseLinkedCompOffIfAny(tx, id);
    await tx.leaveRequest.delete({ where: { id } });
  }, { isolationLevel: "Serializable" });
}
