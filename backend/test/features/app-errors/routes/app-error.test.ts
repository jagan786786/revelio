import { afterEach, describe, expect, it, vi } from "vitest";
import { appErrorBody } from "../../../../src/features/app-errors/dto/app-error.request.js";
import { createTestApp } from "../../../../src/testing/test-app.js";

let api: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => api.app.close());
const report = (payload: object) =>
  api.app.inject({ method: "POST", url: "/v1/app-errors", payload });

describe("POST /v1/app-errors", () => {
  it("counts a broken page, from someone not signed in too", async () => {
    const countAppError = vi.fn();
    api = await createTestApp({ countAppError });
    const response = await report({ message: "x is undefined", path: "/sign-in" });
    expect(response.statusCode).toBe(204);
    expect(countAppError).toHaveBeenCalledOnce();
  });

  it("refuses something else, and too many", async () => {
    const countAppError = vi.fn();
    api = await createTestApp({ countAppError });
    expect((await report({ hello: 1 })).statusCode).toBe(400);
    expect(countAppError).not.toHaveBeenCalled();
    const answers = await Promise.all(
      Array.from({ length: 11 }, () => report({ message: "again" })),
    );
    expect(answers.at(-1)?.statusCode).toBe(429);
  });

  it("keeps personal data out of the log", () => {
    const parsed = appErrorBody.parse({
      message: 'No user ravi.teja@gmail.com, "+91 98490 12345"',
      path: "/admin/enquiries?q=Ravi",
      stack: "at a (https://fairquote.in/_next/x.js?name=Ravi:10:5)",
      buyerName: "Ravi",
    });
    expect(JSON.stringify(parsed)).not.toMatch(/ravi|98490|12345/i);
    expect(parsed.path).toBe("/admin/enquiries");
    expect(parsed.stack).toContain("/_next/x.js:10:5");
  });
});
