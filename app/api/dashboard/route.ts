import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { getDashboardOperationalSummary } from "@/services/roster-analytics.service";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get("year");
    const monthParam = searchParams.get("month");
    const data = await getDashboardOperationalSummary({
      year: yearParam ? Number(yearParam) : null,
      month: monthParam ? Number(monthParam) : null,
    });
    return NextResponse.json(data);
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
