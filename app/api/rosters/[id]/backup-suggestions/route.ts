import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { getBackupSuggestionsForRoster } from "@/services/change-management.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const shiftDate = searchParams.get("shiftDate") ?? "";
    const excludeEmployeeId = searchParams.get("excludeEmployeeId");
    const result = await getBackupSuggestionsForRoster(id, {
      shiftDate,
      excludeEmployeeId,
    });
    return NextResponse.json({ result });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
