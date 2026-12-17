import { NextResponse } from "next/server";
import { connection } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import { createProcess, listProcesses } from "@/services/process.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listProcesses({
      search: searchParams.get("search") ?? undefined,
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
    const created = await createProcess(body);
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
