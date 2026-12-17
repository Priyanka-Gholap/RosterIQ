import { NextResponse } from "next/server";
import { AssignmentStatus } from "@/generated/prisma/browser";
import { ServiceError, toPublicErrorResponse } from "@/lib/errors";
import {
  deleteAssignment,
  transitionAssignmentStatus,
  updateAssignment,
} from "@/services/assignment.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ServiceError("Invalid request body.", { statusCode: 400 });
    }

    const record = body as Record<string, unknown>;
    if (record.action === "transitionStatus") {
      const targetStatus = record.status;
      if (
        typeof targetStatus !== "string" ||
        !Object.values(AssignmentStatus).includes(targetStatus as AssignmentStatus)
      ) {
        throw new ServiceError("Valid target status is required.", { statusCode: 400 });
      }
      const item = await transitionAssignmentStatus(
        id,
        targetStatus as AssignmentStatus,
      );
      return NextResponse.json({ item });
    }

    const item = await updateAssignment(id, body);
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
    await deleteAssignment(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
