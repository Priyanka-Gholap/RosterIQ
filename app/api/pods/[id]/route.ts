import { NextResponse } from "next/server";
import { ServiceError, toPublicErrorResponse } from "@/lib/errors";
import { assignPodLead, updatePod } from "@/services/pod.service";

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
    if (record.action === "assignLead") {
      const leadId =
        typeof record.leadId === "string" && record.leadId.trim()
          ? record.leadId.trim()
          : null;
      const item = await assignPodLead(id, leadId);
      return NextResponse.json({ item });
    }

    const item = await updatePod(id, body);
    return NextResponse.json({ item });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
