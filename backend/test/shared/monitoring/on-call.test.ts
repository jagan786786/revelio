import { describe, expect, it } from "vitest";
import { EmailRefusedError, type Email } from "../../../src/shared/email/email-sender.js";
import { OnCall } from "../../../src/shared/monitoring/on-call.js";

function setUp(recipients: string[], failing: Record<string, Error> = {}) {
  const logged: string[] = [];
  const sent: Email[] = [];
  const log = (level: string) => (_fields: unknown, message?: string) => {
    logged.push(`${level}: ${message ?? ""}`);
  };
  const logger = { info: log("info"), warn: log("warn"), error: log("error") } as never;
  const sender = {
    send: (email: Email) => {
      const failure = failing[email.to[0] ?? ""];
      if (failure) return Promise.reject(failure);
      sent.push(email);
      return Promise.resolve();
    },
  };
  return {
    onCall: new OnCall(logger, sender, { recipients, environment: "staging" }),
    logged,
    sent,
  };
}
const alert = {
  name: "database_down",
  status: "firing",
  message: "No database.",
  at: new Date("2026-12-24T06:00:30Z"),
} as const;

describe("OnCall", () => {
  it("logs an error and emails the owner", async () => {
    const { onCall, logged, sent } = setUp(["owner@example.com"]);
    await onCall.notify(alert);
    expect(logged).toEqual(["error: No database."]);
    expect(sent[0]).toMatchObject({
      to: ["owner@example.com"],
      subject: "PROBLEM FairQuote API (staging): database_down",
    });
  });

  it("a test alert goes the same way, marked as a test", async () => {
    const { onCall, sent } = setUp(["owner@example.com"]);
    await onCall.notify({ ...alert, status: "test" });
    expect(sent[0]?.subject).toMatch(/^TEST /);
  });

  it("a mistyped address doesn't keep the alert from the others", async () => {
    const wrong = { "typo@example": new EmailRefusedError("422") };
    const { onCall, logged, sent } = setUp(["typo@example", "owner@example.com"], wrong);
    await onCall.notify(alert);
    expect(sent.map((email) => email.to)).toEqual([["owner@example.com"]]);
    expect(logged.join()).toContain("was refused");
    // The test alert is there to find exactly this.
    await expect(onCall.notify({ ...alert, status: "test" })).rejects.toThrow(/refused/);
  });

  it("asks for another try when the provider is down, with the same keys", async () => {
    const failing: Record<string, Error> = { "b@example.com": new Error("503") };
    const { onCall, sent } = setUp(["a@example.com", "b@example.com"], failing);
    await expect(onCall.notify(alert)).rejects.toThrow("503");
    delete failing["b@example.com"];
    await onCall.notify(alert);
    const keys = sent.map((email) => email.idempotencyKey);
    expect(keys[0]).toBe(keys[1]); // the provider drops the second one to a
    expect(new Set(keys).size).toBe(2);
  });

  it("without an address it still logs", async () => {
    const { onCall, logged, sent } = setUp([]);
    await onCall.notify(alert);
    expect([logged.length, sent.length]).toEqual([1, 0]);
  });
});
