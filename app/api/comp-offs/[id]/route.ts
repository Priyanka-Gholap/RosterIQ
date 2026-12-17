import { NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import {
  deleteCompOff,
  transitionCompOff,
  updateCompOff,
} from "@/services/comp-off.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const action =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>).action
        : undefined;
    const item = action === "transition"
      ? await transitionCompOff(id, body)
      : await updateCompOff(id, body);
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
    await deleteCompOff(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
