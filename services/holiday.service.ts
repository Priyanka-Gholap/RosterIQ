import { HolidayScope, type Prisma } from "@/generated/prisma/client";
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
import { validateHolidayPayload } from "@/lib/validators/governance";

export interface HolidayDTO {
  id: string;
  name: string;
  date: string;
  scope: HolidayScope;
  brandId: string | null;
  brandName: string | null;
  brandProcessId: string | null;
  brandProcessLabel: string | null;
  isMandatoryOff: boolean;
  description: string | null;
}

export interface HolidayListResponse extends PaginatedResult<HolidayDTO> {
  brands: Array<{ id: string; name: string }>;
  brandProcesses: Array<{
    id: string;
    brandName: string;
    processName: string;
  }>;
}

const holidayInclude = {
  brand: { select: { id: true, name: true } },
  brandProcess: {
    include: {
      brand: { select: { name: true } },
      process: { select: { name: true } },
    },
  },
} satisfies Prisma.HolidayInclude;

type HolidayRecord = Prisma.HolidayGetPayload<{ include: typeof holidayInclude }>;

function serializeHoliday(record: HolidayRecord): HolidayDTO {
  return {
    id: record.id,
    name: record.name,
    date: toIsoDateString(record.date) ?? "",
    scope: record.scope,
    brandId: record.brandId,
    brandName: record.brand?.name ?? null,
    brandProcessId: record.brandProcessId,
    brandProcessLabel: record.brandProcess
      ? `${record.brandProcess.brand.name} — ${record.brandProcess.process.name}`
      : null,
    isMandatoryOff: record.isMandatoryOff,
    description: record.description,
  };
}

async function assertHolidayIntegrity(
  tx: Prisma.TransactionClient,
  input: {
    name: string;
    date: Date;
    scope: HolidayScope;
    brandId: string | null;
    brandProcessId: string | null;
  },
  excludeId?: string,
) {
  if (input.scope === HolidayScope.BRAND && input.brandId) {
    const brand = await tx.brand.findUnique({
      where: { id: input.brandId },
      select: { id: true },
    });
    if (!brand) {
      throw new ServiceError("Selected brand does not exist.", {
        statusCode: 400,
        code: "INVALID_BRAND",
        fieldErrors: { brandId: "Selected brand does not exist." },
      });
    }
  }

  if (input.scope === HolidayScope.BRAND_PROCESS && input.brandProcessId) {
    const bp = await tx.brandProcess.findUnique({
      where: { id: input.brandProcessId },
      select: { id: true },
    });
    if (!bp) {
      throw new ServiceError("Selected Brand & Process does not exist.", {
        statusCode: 400,
        code: "INVALID_BRAND_PROCESS",
        fieldErrors: { brandProcessId: "Selected Brand & Process does not exist." },
      });
    }
  }

  const existing = await tx.holiday.findFirst({
    where: {
      id: excludeId ? { not: excludeId } : undefined,
      date: input.date,
      scope: input.scope,
      brandId: input.brandId,
      brandProcessId: input.brandProcessId,
    },
    select: { id: true, name: true },
  });

  if (existing) {
    throw new ServiceError(
      `A ${input.scope.toLowerCase().replace("_", " ")} holiday ("${existing.name}") already exists on ${toIsoDateString(input.date)} for this target.`,
      {
        statusCode: 409,
        code: "DUPLICATE_HOLIDAY",
        fieldErrors: {
          date: "A holiday for this scope and date already exists.",
        },
      },
    );
  }
}

export async function listHolidays(params: {
  search?: string;
  scope?: string;
  brandId?: string;
  mandatory?: string;
  year?: string;
  pagination: PaginationParams;
}): Promise<HolidayListResponse> {
  const prisma = getPrismaClient();
  const where: Prisma.HolidayWhereInput = {};
  const andFilters: Prisma.HolidayWhereInput[] = [];

  const search = params.search?.trim();
  if (search) {
    andFilters.push({ OR: [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { brand: { name: { contains: search, mode: "insensitive" } } },
      { brandProcess: { brand: { name: { contains: search, mode: "insensitive" } } } },
      { brandProcess: { process: { name: { contains: search, mode: "insensitive" } } } },
    ] });
  }

  if (
    params.scope &&
    params.scope !== "all" &&
    Object.values(HolidayScope).includes(params.scope as HolidayScope)
  ) {
    where.scope = params.scope as HolidayScope;
  }

  if (params.brandId && params.brandId !== "all") {
    andFilters.push({ OR: [
      { scope: HolidayScope.COMPANY_WIDE },
      { brandId: params.brandId },
      { brandProcess: { brandId: params.brandId } },
    ] });
  }

  if (params.mandatory === "mandatory") {
    where.isMandatoryOff = true;
  } else if (params.mandatory === "optional") {
    where.isMandatoryOff = false;
  }

  if (params.year && /^\d{4}$/.test(params.year)) {
    const yearNum = Number(params.year);
    where.date = {
      gte: new Date(`${yearNum}-01-01T00:00:00.000Z`),
      lte: new Date(`${yearNum}-12-31T00:00:00.000Z`),
    };
  }

  if (andFilters.length > 0) where.AND = andFilters;

  const { page, pageSize } = params.pagination;

  const [total, records, brands, brandProcesses] = await Promise.all([
    prisma.holiday.count({ where }),
    prisma.holiday.findMany({
      where,
      include: holidayInclude,
      orderBy: [{ date: "asc" }, { scope: "asc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.brandProcess.findMany({
      include: {
        brand: { select: { name: true } },
        process: { select: { name: true } },
      },
      orderBy: [{ brand: { name: "asc" } }, { process: { name: "asc" } }],
    }),
  ]);

  return {
    items: records.map(serializeHoliday),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    brands,
    brandProcesses: brandProcesses.map((bp) => ({
      id: bp.id,
      brandName: bp.brand.name,
      processName: bp.process.name,
    })),
  };
}

export async function createHoliday(raw: unknown): Promise<HolidayDTO> {
  const input = validateHolidayPayload(raw);
  const prisma = getPrismaClient();

  const created = await prisma.$transaction(async (tx) => {
    await assertHolidayIntegrity(tx, input);

    return tx.holiday.create({
      data: input,
      include: holidayInclude,
    });
  }, {
    isolationLevel: "Serializable",
    maxWait: PHASE4_TRANSACTION_MAX_WAIT_MS,
  });

  return serializeHoliday(created);
}

export async function updateHoliday(id: string, raw: unknown): Promise<HolidayDTO> {
  const input = validateHolidayPayload(raw);
  const prisma = getPrismaClient();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.holiday.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new ServiceError("Holiday not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    await assertHolidayIntegrity(tx, input, id);

    return tx.holiday.update({
      where: { id },
      data: input,
      include: holidayInclude,
    });
  }, { isolationLevel: "Serializable" });

  return serializeHoliday(updated);
}

export async function deleteHoliday(id: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.holiday.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new ServiceError("Holiday not found.", {
      statusCode: 404,
      code: "NOT_FOUND",
    });
  }
  await prisma.holiday.delete({ where: { id } });
}
