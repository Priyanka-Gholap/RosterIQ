import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { archivePublishedRoster } from "@/services/roster.service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const item = await archivePublishedRoster(id);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
