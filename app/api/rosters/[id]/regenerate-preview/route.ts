import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { previewRosterRegeneration } from "@/services/roster.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const preserveManualOverrides = body?.preserveManualOverrides !== false;
    const preview = await previewRosterRegeneration(id, { preserveManualOverrides });
    return NextResponse.json({ preview });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
