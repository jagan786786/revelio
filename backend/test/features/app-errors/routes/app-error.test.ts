import { pino } from "pino";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appErrorBody } from "../../../../src/features/app-errors/dto/app-error.request.js";
import { LOG_OPTIONS } from "../../../../src/shared/logging/logger.js";
import { createTestApp } from "../../../../src/testing/test-app.js";

let api: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => api.app.close());
const report = (payload: object) =>
  api.app.inject({ method: "POST", url: "/v1/app-errors", payload });

describe("POST /v1/app-errors", () => {
  it("counts a broken page, from someone not signed in too", async () => {
    const countAppError = vi.fn();
    api = await createTestApp({ countAppError });
    const response = await report({ kind: "TypeError", page: "/sign-in" });
    expect(response.statusCode).toBe(204);
    expect(countAppError).toHaveBeenCalledOnce();
  });

  it("refuses something else, and too many", async () => {
    const countAppError = vi.fn();
    api = await createTestApp({ countAppError });
    expect((await report([1])).statusCode).toBe(400);
    expect(countAppError).not.toHaveBeenCalled();
    const answers = await Promise.all(Array.from({ length: 11 }, () => report({ kind: "Error" })));
    expect(answers.at(-1)?.statusCode).toBe(429);
  });

  it("takes no free text, wherever someone puts it", async () => {
    const lines: string[] = [];
    const logger = pino({ ...LOG_OPTIONS }, { write: (line: string) => lines.push(line) });
    api = await createTestApp({ logger });
    const secret = "Ravi Teja, +91 (984) 901-2345: please ring after six";
    const response = await report({
      ...{ kind: secret, page: secret, message: secret, stack: secret, note: secret },
      ...{ digest: "9849012345", reactCode: 98490, places: [secret, `/_next/${secret}.js:1:1`] },
    });
    expect(response.statusCode).toBe(204);
    // Without the logger's own numbers and ids: they can hold any digits.
    const log = lines.join("").replace(/"(time|responseTime|pid|reqId)":[^,}]+/g, "");
    expect(log).toContain("a page broke");
    expect(log).not.toMatch(/ravi|teja|984|2345|ring|after/i);
  });

  it("keeps what says where it broke", () => {
    const place = "_next/static/chunks/0wpo-le6uzxnj.js:1:2345";
    const known = { kind: "TypeError", page: "/admin/offers", digest: "42", reactCode: 418 };
    const report = { ...known, places: ["chrome-extension://x/a.js:1:1", place] };
    expect(appErrorBody.parse(report)).toEqual({ ...known, places: [place] });
    for (const page of ["/admin/enquiries?q=ravi", "/ravi-teja", "/admin/ravi"]) {
      expect(appErrorBody.parse({ page }).page).toBe("other");
    }
    const words = [
      "ravi-teja",
      "chunks/ravi-teja",
      "chunks/ravitejasharm",
      "ravi/chunks/0wpo-le6uzxnj",
    ];
    const places = words.map((word) => `_next/static/${word}.js:1:1`);
    expect(appErrorBody.parse({ places }).places).toEqual([]);
  });
});
