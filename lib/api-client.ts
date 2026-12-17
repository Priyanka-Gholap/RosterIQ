import type { ApiErrorPayload, FieldErrors } from "@/lib/errors";

export class ClientApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fieldErrors?: FieldErrors;

  constructor(payload: ApiErrorPayload, statusCode: number) {
    super(payload.error);
    this.name = "ClientApiError";
    this.statusCode = statusCode;
    this.code = payload.code;
    this.fieldErrors = payload.fieldErrors;
  }
}

export async function apiRequest<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    cache: init?.cache ?? "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorPayload: ApiErrorPayload =
      data && typeof data === "object" && "error" in data
        ? (data as ApiErrorPayload)
        : {
            error: "Unable to complete the request.",
            code: "REQUEST_FAILED",
          };
    throw new ClientApiError(errorPayload, response.status);
  }

  return data as T;
}
