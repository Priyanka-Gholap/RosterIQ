import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { analyzeAvailabilityImpact } from "@/services/change-management.service";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const result = await analyzeAvailabilityImpact(body);
    return NextResponse.json({ result });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
