import { NextResponse } from "next/server";
import { connection } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import { createAssignment, listAssignments } from "@/services/assignment.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listAssignments({
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      role: searchParams.get("role") ?? undefined,
      brandId: searchParams.get("brandId") ?? undefined,
      processId: searchParams.get("processId") ?? undefined,
      employeeId: searchParams.get("employeeId") ?? undefined,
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
    const created = await createAssignment(body);
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
