import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@/generated/prisma/client";
import { ServiceError, toPublicErrorResponse } from "@/lib/errors";

test("database pool and connection failures return 503", async (t) => {
  t.mock.method(console, "error", () => {});

  const errors = [
    Object.assign(new Error("database host unavailable"), { code: "P1001" }),
    Object.assign(new Error("pool wait expired"), { code: "P2024" }),
    Object.assign(new Error("connection limit reached"), { code: "P2037" }),
    Object.assign(new Error("driver adapter error"), {
      cause: { code: "53300" },
    }),
    Object.assign(new Error("driver adapter error"), {
      cause: { code: "ECONNRESET" },
    }),
  ];

  for (const error of errors) {
    const response = toPublicErrorResponse(error);
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.code, "DATABASE_UNAVAILABLE");
  }
});

test("service conflicts remain client errors", async () => {
  const response = toPublicErrorResponse(
    new ServiceError("Duplicate working rule.", {
      statusCode: 409,
      code: "OVERLAPPING_WORKING_RULE",
    }),
  );
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.code, "OVERLAPPING_WORKING_RULE");
});

test("transaction startup timeouts return a safe retryable service response", async (t) => {
  t.mock.method(console, "error", () => {});

  const error = new Prisma.PrismaClientKnownRequestError(
    "Transaction API error: Unable to start a transaction in the given time.",
    {
      code: "P2028",
      clientVersion: "7.10.1",
      meta: { modelName: "Holiday" },
    },
  );
  const response = toPublicErrorResponse(error);
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.code, "TRANSACTION_START_TIMEOUT");
  assert.match(body.error, /try again shortly/i);
});

test("non-startup P2028 errors are not classified as transaction startup timeouts", async (t) => {
  t.mock.method(console, "error", () => {});

  const error = new Prisma.PrismaClientKnownRequestError(
    "Transaction already closed: the interactive transaction expired.",
    { code: "P2028", clientVersion: "7.10.1" },
  );
  const response = toPublicErrorResponse(error);
  const body = await response.json();

  assert.equal(response.status, 500);
  assert.equal(body.code, "INTERNAL_ERROR");
});

test("unexpected errors remain internal errors", async (t) => {
  t.mock.method(console, "error", () => {});

  const response = toPublicErrorResponse(new Error("unexpected failure"));
  const body = await response.json();

  assert.equal(response.status, 500);
  assert.equal(body.code, "INTERNAL_ERROR");
});
