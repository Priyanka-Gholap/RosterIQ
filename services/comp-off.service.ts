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
import {
  getPrismaClient,
  PHASE4_TRANSACTION_MAX_WAIT_MS,
} from "@/lib/prisma";
import {
  validateCompOffCreatePayload,
  validateCompOffTransitionPayload,
} from "@/lib/validators/governance";

export interface CompOffDTO {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  earnedDate: string;
  availableFrom: string;
  expiresAt: string | null;
  status: CompOffStatus;
  earnedReason: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  approvalNotes: string | null;
  usedDate: string | null;
  usedLeaveRequest: {
    id: string;
    startDate: string;
    endDate: string;
    status: RequestStatus;
  } | null;
  canDelete: boolean;
}

export interface CompOffListResponse extends PaginatedResult<CompOffDTO> {
  employees: Array<{
    id: string;
    employeeCode: string;
    name: string;
    isActive: boolean;
  }>;
  eligibleLeaves: Array<{
    id: string;
    employeeId: string;
    startDate: string;
    endDate: string;
    status: RequestStatus;
  }>;
}

const compOffInclude = {
  employee: {
    select: { id: true, employeeCode: true, name: true },
  },
  approvedBy: {
    select: { id: true, employeeCode: true, name: true },
  },
  usedLeaveRequest: {
    select: { id: true, startDate: true, endDate: true, status: true },
  },
} satisfies Prisma.CompOffInclude;

type CompOffRecord = Prisma.CompOffGetPayload<{ include: typeof compOffInclude }>;

function serializeCompOff(record: CompOffRecord): CompOffDTO {
  return {
    id: record.id,
    employeeId: record.employeeId,
    employeeCode: record.employee.employeeCode,
    employeeName: record.employee.name,
    earnedDate: toIsoDateString(record.earnedDate) ?? "",
    availableFrom: toIsoDateString(record.availableFrom) ?? "",
    expiresAt: toIsoDateString(record.expiresAt),
    status: record.status,
    earnedReason: record.earnedReason,
    approvedById: record.approvedById,
    approvedByName: record.approvedBy
      ? `${record.approvedBy.employeeCode} — ${record.approvedBy.name}`
      : null,
    approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
    approvalNotes: record.approvalNotes,
    usedDate: toIsoDateString(record.usedDate),
    usedLeaveRequest: record.usedLeaveRequest
      ? {
          id: record.usedLeaveRequest.id,
          startDate: toIsoDateString(record.usedLeaveRequest.startDate) ?? "",
          endDate: toIsoDateString(record.usedLeaveRequest.endDate) ?? "",
          status: record.usedLeaveRequest.status,
        }
      : null,
    canDelete:
      !record.usedLeaveRequestId &&
      (record.status === CompOffStatus.PENDING_APPROVAL ||
        record.status === CompOffStatus.REJECTED),
  };
}

export async function listCompOffs(params: {
  search?: string;
  employeeId?: string;
  status?: string;
  pagination: PaginationParams;
}): Promise<CompOffListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.CompOffWhereInput = {};

  const search = params.search?.trim();
  if (search) {
    where.OR = [
      { earnedReason: { contains: search, mode: "insensitive" } },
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
    Object.values(CompOffStatus).includes(params.status as CompOffStatus)
  ) {
    where.status = params.status as CompOffStatus;
  }

  const { page, pageSize } = params.pagination;

  const [total, records, employees, eligibleLeaves] = await Promise.all([
    prisma.compOff.count({ where }),
    prisma.compOff.findMany({
      where,
      include: compOffInclude,
      orderBy: [{ status: "asc" }, { earnedDate: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.employee.findMany({
      select: { id: true, employeeCode: true, name: true, isActive: true },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.leaveRequest.findMany({
      where: {
        leaveType: LeaveType.COMP_OFF,
        status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
        compOff: null,
      },
      select: { id: true, employeeId: true, startDate: true, endDate: true, status: true },
      orderBy: { startDate: "desc" },
    }),
  ]);

  return {
    items: records.map(serializeCompOff),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    employees,
    eligibleLeaves: eligibleLeaves.map((l) => ({
      id: l.id,
      employeeId: l.employeeId,
      startDate: toIsoDateString(l.startDate) ?? "",
      endDate: toIsoDateString(l.endDate) ?? "",
      status: l.status,
    })),
  };
}

export async function createCompOff(raw: unknown): Promise<CompOffDTO> {
  const input = validateCompOffCreatePayload(raw);
  const prisma = getPrismaClient();

  const created = await prisma.$transaction(async (tx) => {
    const employee = await tx.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, isActive: true, name: true },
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
        `Inactive employee ${employee.name} cannot earn new comp-off credits.`,
        {
          statusCode: 400,
          code: "INACTIVE_EMPLOYEE",
          fieldErrors: { employeeId: "Employee must be active." },
        },
      );
    }

    const duplicate = await tx.compOff.findFirst({
      where: {
        employeeId: input.employeeId,
        earnedDate: input.earnedDate,
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ServiceError(
        `A comp-off record already exists for ${employee.name} on earned date ${toIsoDateString(input.earnedDate)}.`,
        {
          statusCode: 409,
          code: "DUPLICATE_COMPOFF",
          fieldErrors: { earnedDate: "Comp-off already recorded for this earned date." },
        },
      );
    }

    return tx.compOff.create({
      data: {
        employeeId: input.employeeId,
        earnedDate: input.earnedDate,
        availableFrom: input.availableFrom,
        expiresAt: input.expiresAt,
        status: CompOffStatus.PENDING_APPROVAL,
        earnedReason: input.earnedReason,
      },
      include: compOffInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeCompOff(created);
}

export async function updateCompOff(id: string, raw: unknown): Promise<CompOffDTO> {
  const input = validateCompOffCreatePayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.compOff.findUnique({
      where: { id },
      select: { id: true, status: true, usedLeaveRequestId: true },
    });
    if (!existing) {
      throw new ServiceError("Comp-off record not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }
    if (existing.status !== CompOffStatus.PENDING_APPROVAL || existing.usedLeaveRequestId) {
      throw new ServiceError("Only unlinked PENDING_APPROVAL comp-offs can be edited.", {
        statusCode: 409,
        code: "COMPOFF_NOT_EDITABLE",
      });
    }

    const employee = await tx.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, isActive: true, name: true },
    });
    if (!employee || !employee.isActive) {
      throw new ServiceError("Select an active employee for the comp-off credit.", {
        statusCode: 400,
        code: "INVALID_EMPLOYEE",
        fieldErrors: { employeeId: "Employee must exist and be active." },
      });
    }

    const duplicate = await tx.compOff.findFirst({
      where: {
        id: { not: id },
        employeeId: input.employeeId,
        earnedDate: input.earnedDate,
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ServiceError(
        `A comp-off record already exists for ${employee.name} on earned date ${toIsoDateString(input.earnedDate)}.`,
        {
          statusCode: 409,
          code: "DUPLICATE_COMPOFF",
          fieldErrors: { earnedDate: "Comp-off already recorded for this earned date." },
        },
      );
    }

    return tx.compOff.update({
      where: { id },
      data: {
        employeeId: input.employeeId,
        earnedDate: input.earnedDate,
        availableFrom: input.availableFrom,
        expiresAt: input.expiresAt,
        earnedReason: input.earnedReason,
      },
      include: compOffInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeCompOff(updated);
}

export async function transitionCompOff(
  id: string,
  raw: unknown,
): Promise<CompOffDTO> {
  const input = validateCompOffTransitionPayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.compOff.findUnique({
      where: { id },
      select: {
        id: true,
        employeeId: true,
        status: true,
        availableFrom: true,
        expiresAt: true,
        usedLeaveRequestId: true,
      },
    });
    if (!existing) {
      throw new ServiceError("Comp-off record not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (
      (input.status === CompOffStatus.AVAILABLE ||
        input.status === CompOffStatus.REJECTED) &&
      existing.status !== CompOffStatus.PENDING_APPROVAL
    ) {
      throw new ServiceError(
        "Only PENDING_APPROVAL comp-offs can be approved or rejected.",
        { statusCode: 409, code: "INVALID_STATUS_TRANSITION" },
      );
    }

    if (input.status === CompOffStatus.AVAILABLE) {
      const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
      if (existing.expiresAt && existing.expiresAt < todayUtc) {
        throw new ServiceError(
          "An expired comp-off credit cannot be approved as available.",
          {
            statusCode: 409,
            code: "COMPOFF_ALREADY_EXPIRED",
            fieldErrors: { status: "The expiry date has already passed." },
          },
        );
      }
    }

    if (
      (input.status === CompOffStatus.USED || input.status === CompOffStatus.EXPIRED) &&
      existing.status !== CompOffStatus.AVAILABLE
    ) {
      throw new ServiceError(
        "Only AVAILABLE comp-offs can be marked as USED or EXPIRED.",
        { statusCode: 409, code: "INVALID_STATUS_TRANSITION" },
      );
    }

    if (input.status === CompOffStatus.EXPIRED) {
      const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
      if (!existing.expiresAt || existing.expiresAt > todayUtc) {
        throw new ServiceError(
          "A comp-off can be marked expired only after its expiry date has passed.",
          {
            statusCode: 409,
            code: "COMPOFF_NOT_EXPIRED",
            fieldErrors: { status: "Expiry date has not passed." },
          },
        );
      }
    }

    if (input.approvedById) {
      const approver = await tx.employee.findUnique({
        where: { id: input.approvedById },
        select: { id: true, isActive: true },
      });
      if (!approver || !approver.isActive) {
        throw new ServiceError("Approver must be an active employee.", {
          statusCode: 400,
          code: "INVALID_APPROVER",
          fieldErrors: { approvedById: "Approver must be an active employee." },
        });
      }
    }

    let resolvedUsedDate = input.usedDate;
    let resolvedLeaveId = input.usedLeaveRequestId;

    if (input.status === CompOffStatus.USED) {
      if (resolvedLeaveId) {
        const leave = await tx.leaveRequest.findUnique({
          where: { id: resolvedLeaveId },
          include: { compOff: { select: { id: true } } },
        });
        if (!leave || leave.employeeId !== existing.employeeId) {
          throw new ServiceError(
            "Linked leave request does not belong to this employee.",
            {
              statusCode: 400,
              code: "INVALID_LEAVE_LINK",
              fieldErrors: { usedLeaveRequestId: "Invalid leave request selection." },
            },
          );
        }
        if (leave.leaveType !== LeaveType.COMP_OFF) {
          throw new ServiceError(
            "Linked leave request must have type COMP_OFF.",
            { statusCode: 400, code: "INVALID_LEAVE_TYPE" },
          );
        }
        if (
          leave.status === RequestStatus.REJECTED ||
          leave.status === RequestStatus.CANCELLED
        ) {
          throw new ServiceError(
            "Cannot link a rejected or cancelled leave request.",
            { statusCode: 409, code: "INVALID_LEAVE_STATUS" },
          );
        }
        if (
          leave.isHalfDay ||
          Number(leave.totalDays) !== 1 ||
          leave.startDate.getTime() !== leave.endDate.getTime()
        ) {
          throw new ServiceError(
            "A comp-off credit can only be linked to one full leave day.",
            {
              statusCode: 400,
              code: "INVALID_COMPOFF_LEAVE_LENGTH",
              fieldErrors: { usedLeaveRequestId: "Choose a one-day full-day leave request." },
            },
          );
        }
        if (leave.compOff && leave.compOff.id !== id) {
          throw new ServiceError(
            "That leave request is already linked to another comp-off.",
            { statusCode: 409, code: "LEAVE_ALREADY_LINKED" },
          );
        }
        resolvedUsedDate = resolvedUsedDate ?? leave.startDate;
        if (resolvedUsedDate.getTime() !== leave.startDate.getTime()) {
          throw new ServiceError(
            "The used date must match the linked leave date.",
            {
              statusCode: 400,
              code: "COMPOFF_LEAVE_DATE_MISMATCH",
              fieldErrors: { usedDate: "Must match the linked leave date." },
            },
          );
        }
      }

      if (resolvedUsedDate && resolvedUsedDate < existing.availableFrom) {
        throw new ServiceError(
          `Used date cannot be earlier than available-from date (${toIsoDateString(existing.availableFrom)}).`,
          {
            statusCode: 400,
            code: "USED_BEFORE_AVAILABLE",
            fieldErrors: { usedDate: "Used date precedes availability window." },
          },
        );
      }

      if (
        resolvedUsedDate &&
        existing.expiresAt &&
        resolvedUsedDate > existing.expiresAt
      ) {
        throw new ServiceError(
          `Used date cannot exceed expiry date (${toIsoDateString(existing.expiresAt)}).`,
          {
            statusCode: 400,
            code: "USED_AFTER_EXPIRY",
            fieldErrors: { usedDate: "Used date exceeds expiry date." },
          },
        );
      }
    } else {
      resolvedUsedDate = null;
      resolvedLeaveId = null;
    }

    const isDecision =
      input.status === CompOffStatus.AVAILABLE ||
      input.status === CompOffStatus.REJECTED;

    return tx.compOff.update({
      where: { id },
      data: {
        status: input.status,
        approvedById: isDecision ? input.approvedById : undefined,
        approvedAt: isDecision ? new Date() : undefined,
        approvalNotes: input.approvalNotes ?? undefined,
        usedDate: input.status === CompOffStatus.USED ? resolvedUsedDate : undefined,
        usedLeaveRequestId:
          input.status === CompOffStatus.USED ? resolvedLeaveId : undefined,
      },
      include: compOffInclude,
    });
  }, {
    isolationLevel: "Serializable",
    maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS,
  });

  return serializeCompOff(updated);
}

export async function deleteCompOff(id: string): Promise<void> {
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.compOff.findUnique({
      where: { id },
      select: { id: true, status: true, usedLeaveRequestId: true },
    });
    if (!existing) {
      throw new ServiceError("Comp-off record not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    if (
      existing.usedLeaveRequestId ||
      (existing.status !== CompOffStatus.PENDING_APPROVAL &&
        existing.status !== CompOffStatus.REJECTED)
    ) {
      throw new ServiceError(
        "Only unlinked PENDING_APPROVAL or REJECTED comp-off records can be deleted.",
        { statusCode: 409, code: "COMPOFF_IMMUTABLE" },
      );
    }

    await tx.compOff.delete({ where: { id } });
  }, { isolationLevel: "Serializable" });
}
