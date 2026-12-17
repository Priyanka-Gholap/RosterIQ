import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { deleteHoliday, updateHoliday } from "@/services/holiday.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const item = await updateHoliday(id, body);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await deleteHoliday(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
