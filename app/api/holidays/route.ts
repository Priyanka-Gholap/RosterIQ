import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import { createHoliday, listHolidays } from "@/services/holiday.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listHolidays({
      search: searchParams.get("search") ?? undefined,
      scope: searchParams.get("scope") ?? undefined,
      brandId: searchParams.get("brandId") ?? undefined,
      mandatory: searchParams.get("mandatory") ?? undefined,
      year: searchParams.get("year") ?? undefined,
      pagination: parsePaginationParams(searchParams, 10),
    });
    return NextResponse.json(result);
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const item = await createHoliday(body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
