import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import {
  cancelRosterEntry,
  editRosterEntrySchedule,
  reassignRosterEntry,
} from "@/services/roster.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    const { id, entryId } = await context.params;
    const body = await request.json().catch(() => null);
    const isScheduleEdit = Boolean(
      body &&
      typeof body === "object" &&
      ("shiftDate" in body || "startTime" in body || "endTime" in body),
    );
    const item = isScheduleEdit
      ? await editRosterEntrySchedule(id, entryId, body)
      : await reassignRosterEntry(id, entryId, body);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    const { id, entryId } = await context.params;
    const item = await cancelRosterEntry(id, entryId);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
