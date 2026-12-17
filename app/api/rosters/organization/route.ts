import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { generateOrganizationRoster } from "@/services/roster.service";

export async function POST(request: Request) {
  await connection();
  try {
    const body = await request.json().catch(() => null);
    const result = await generateOrganizationRoster(body);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
