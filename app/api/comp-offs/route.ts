import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import { createCompOff, listCompOffs } from "@/services/comp-off.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listCompOffs({
      search: searchParams.get("search") ?? undefined,
      employeeId: searchParams.get("employeeId") ?? undefined,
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
    const item = await createCompOff(body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
