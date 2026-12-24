import { describe, expect, it } from "vitest";
import type { Email } from "../../../src/shared/email/email-sender.js";
import { OnCall } from "../../../src/shared/monitoring/on-call.js";

function setUp(recipients: string[]) {
  const logged: string[] = [];
  const sent: Email[] = [];
  const log = (level: string) => (_fields: unknown, message?: string) => {
    logged.push(`${level}: ${message ?? ""}`);
  };
  const logger = { info: log("info"), warn: log("warn"), error: log("error") } as never;
  const sender = {
    send: (email: Email) => {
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
const alert = { name: "database_down", status: "firing", message: "No database." } as const;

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

  it("without an address it still logs", async () => {
    const { onCall, logged, sent } = setUp([]);
    await onCall.notify(alert);
    expect([logged.length, sent.length]).toEqual([1, 0]);
  });
});
