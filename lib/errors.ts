import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

export type FieldErrors = Record<string, string>;

export class ServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fieldErrors?: FieldErrors;

  constructor(
    message: string,
    options?: {
      statusCode?: number;
      code?: string;
      fieldErrors?: FieldErrors;
    },
  ) {
    super(message);
    this.name = "ServiceError";
    this.statusCode = options?.statusCode ?? 400;
    this.code = options?.code ?? "BAD_REQUEST";
    this.fieldErrors = options?.fieldErrors;
  }
}

export interface ApiErrorPayload {
  error: string;
  code: string;
  fieldErrors?: FieldErrors;
}

const DATABASE_CONNECTIVITY_CODES = new Set([
  "P1001", // database host cannot be reached
  "P1002", // database connection timed out
  "P1008", // database operation timed out
  "P1017", // database server closed the connection
  "P2024", // timed out acquiring a connection from the pool
  "P2037", // database connection limit reached
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "ENOTFOUND",
  "ETIMEDOUT",
  "53300", // PostgreSQL too_many_connections
  "08000", // PostgreSQL connection_exception
  "08003", // PostgreSQL connection_does_not_exist
  "08006", // PostgreSQL connection_failure
  "57P01", // PostgreSQL admin_shutdown
  "57P02", // PostgreSQL crash_shutdown
  "57P03", // PostgreSQL cannot_connect_now
]);

function getDatabaseErrorCodes(error: unknown): string[] {
  const codes: string[] = [];
  const pending: unknown[] = [error];
  const visited = new Set<object>();

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== "object" || visited.has(current)) continue;
    visited.add(current);

    if ("code" in current && typeof current.code === "string") {
      codes.push(current.code);
    }
    if ("cause" in current) pending.push(current.cause);
  }

  return codes;
}

function isDatabaseConnectivityError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const pending: unknown[] = [error];
  const visited = new Set<object>();

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== "object" || visited.has(current)) continue;
    visited.add(current);

    const message =
      "message" in current && typeof current.message === "string"
        ? current.message.toLowerCase()
        : "";
    const code = "code" in current && typeof current.code === "string"
      ? current.code
      : "";

    if (DATABASE_CONNECTIVITY_CODES.has(code)) return true;
    if (
      message.includes("database_url is not configured") ||
      message.includes("can't reach database server") ||
      message.includes("connection terminated") ||
      message.includes("econnrefused") ||
      message.includes("timeout expired")
    ) {
      return true;
    }

    if ("cause" in current) pending.push(current.cause);
  }

  return false;
}

export function toPublicErrorResponse(error: unknown): NextResponse<ApiErrorPayload> {
  if (error instanceof ServiceError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        fieldErrors: error.fieldErrors,
      },
      { status: error.statusCode },
    );
  }

  if (isDatabaseConnectivityError(error)) {
    // Keep connection failures diagnosable without logging connection strings,
    // SQL, or driver error details that may contain sensitive data.
    console.error("[RosterIQ Database Error]", {
      name: error instanceof Error ? error.name : "UnknownError",
      codes: getDatabaseErrorCodes(error),
    });
    return NextResponse.json(
      {
        error:
          "Database service is currently unavailable. Please verify your Supabase connection or retry after maintenance.",
        code: "DATABASE_UNAVAILABLE",
      },
      { status: 503 },
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (
      error.code === "P2028" &&
      error.message.toLowerCase().includes("unable to start a transaction in the given time")
    ) {
      // Log only stable, non-sensitive identifiers. The driver error message
      // may contain details that do not belong in application logs.
      console.error("[RosterIQ Transaction Startup Timeout]", {
        code: error.code,
        modelName:
          typeof error.meta?.modelName === "string"
            ? error.meta.modelName
            : undefined,
      });
      return NextResponse.json(
        {
          error:
            "The database could not start this transaction within the allowed time. Please try again shortly; contact an administrator if this continues.",
          code: "TRANSACTION_START_TIMEOUT",
        },
        { status: 503 },
      );
    }

    if (error.code === "P2034") {
      return NextResponse.json(
        {
          error: "This change conflicts with another update. Refresh the record and retry.",
          code: "CONCURRENT_UPDATE",
        },
        { status: 409 },
      );
    }

    if (error.code === "P2002") {
      return NextResponse.json(
        {
          error: "A record with the same unique identifier already exists.",
          code: "DUPLICATE_RECORD",
        },
        { status: 409 },
      );
    }

    if (error.code === "P2003") {
      return NextResponse.json(
        {
          error:
            "This record is referenced by other operational or historical data and cannot be removed.",
          code: "DEPENDENCY_CONFLICT",
        },
        { status: 409 },
      );
    }

    if (error.code === "P2025") {
      return NextResponse.json(
        {
          error: "The requested record could not be found.",
          code: "NOT_FOUND",
        },
        { status: 404 },
      );
    }
  }

  console.error("[RosterIQ API Error]", error);

  return NextResponse.json(
    {
      error: "An unexpected server error occurred while processing the request.",
      code: "INTERNAL_ERROR",
    },
    { status: 500 },
  );
}
