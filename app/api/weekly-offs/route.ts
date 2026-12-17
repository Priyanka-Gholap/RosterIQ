import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import {
  createWeeklyOffPattern,
  listWeeklyOffPatterns,
} from "@/services/weekly-off.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listWeeklyOffPatterns({
      search: searchParams.get("search") ?? undefined,
      employeeId: searchParams.get("employeeId") ?? undefined,
      patternType: searchParams.get("patternType") ?? undefined,
      status: searchParams.get("status") ?? undefined,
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
    const item = await createWeeklyOffPattern(body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
