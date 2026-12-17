import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import {
  createWorkingRule,
  listWorkingRules,
} from "@/services/working-rule.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listWorkingRules({
      search: searchParams.get("search") ?? undefined,
      brandId: searchParams.get("brandId") ?? undefined,
      processId: searchParams.get("processId") ?? undefined,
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
    const item = await createWorkingRule(body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
