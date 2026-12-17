import { NextResponse } from "next/server";
import { connection } from "next/server";
import { ServiceError, toPublicErrorResponse } from "@/lib/errors";
import {
  deleteEmployee,
  getEmployeeById,
  setEmployeeActiveStatus,
  updateEmployee,
} from "@/services/employee.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  try {
    const { id } = await context.params;
    const item = await getEmployeeById(id);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}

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
    if (record.action === "toggleStatus") {
      if (typeof record.isActive !== "boolean") {
        throw new ServiceError("isActive boolean is required.", { statusCode: 400 });
      }
      const item = await setEmployeeActiveStatus(id, record.isActive);
      return NextResponse.json({ item });
    }

    const item = await updateEmployee(id, body);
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
    await deleteEmployee(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
