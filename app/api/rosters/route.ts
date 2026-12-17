import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import {
  generateRoster,
  listRosterWorkspace,
  validateRosterGenerationInput,
} from "@/services/roster.service";

function parsePeriod(searchParams: URLSearchParams) {
  const now = new Date();
  const year = Number(searchParams.get("year") ?? now.getUTCFullYear());
  const month = Number(searchParams.get("month") ?? now.getUTCMonth() + 1);
  return { year, month };
}

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const result = await listRosterWorkspace({
      ...parsePeriod(searchParams),
      scopeBrandProcessId: searchParams.get("scopeBrandProcessId") ?? undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const params = validateRosterGenerationInput(body);
    const item = await generateRoster(body);
    return NextResponse.json(
      { item },
      { status: params.regenerateRosterId ? 200 : 201 },
    );
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
