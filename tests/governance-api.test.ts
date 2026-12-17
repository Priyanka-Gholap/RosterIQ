import assert from "node:assert/strict";
import test from "node:test";
import { POST as createWorkingRule } from "@/app/api/working-rules/route";
import { POST as createHoliday } from "@/app/api/holidays/route";
import { POST as createWeeklyOff } from "@/app/api/weekly-offs/route";
import { POST as createLeave } from "@/app/api/leaves/route";
import { POST as createCompOff } from "@/app/api/comp-offs/route";

const cases = [
  ["working rules", createWorkingRule],
  ["holidays", createHoliday],
  ["weekly offs", createWeeklyOff],
  ["leaves", createLeave],
  ["comp offs", createCompOff],
] as const;

for (const [name, handler] of cases) {
  test(`${name} API rejects invalid payloads with a field validation response`, async () => {
    const response = await handler(
      new Request("http://localhost/api/resource", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.code, "VALIDATION_ERROR");
    assert.ok(body.fieldErrors && Object.keys(body.fieldErrors).length > 0);
  });
}
