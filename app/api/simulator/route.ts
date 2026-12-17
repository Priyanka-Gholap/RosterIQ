import { connection, NextResponse } from "next/server";
import { toPublicErrorResponse } from "@/lib/errors";
import { runWhatIfSimulation } from "@/services/simulator.service";

export async function POST(request: Request) {
  await connection();
  try {
    const body = await request.json().catch(() => null);
    const result = await runWhatIfSimulation(body);
    return NextResponse.json({ result });
  } catch (error) {
    return toPublicErrorResponse(error);
  }
}
