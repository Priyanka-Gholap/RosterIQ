import { NextResponse } from "next/server";
import { connection } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { parsePaginationParams } from "@/lib/pagination";
import { createBrand, listBrands } from "@/services/brand.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listBrands({
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      staffingMode: searchParams.get("staffingMode") ?? undefined,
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
    const created = await createBrand(body);
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
