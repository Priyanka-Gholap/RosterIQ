import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { regenerateRosterControlled } from "@/services/roster.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const item = await regenerateRosterControlled(id, body);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
