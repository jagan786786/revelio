import { describe, expect, it } from "vitest";
import { undeliveredTag } from "../../../src/shared/email/brevo-webhook.js";

const report = (event: string, tags: unknown = ["other", "enquiry_id:1"]) => ({
  ...{ event, email: "a@b.example", id: 26224, "message-id": "<1@smtp-relay>" },
  tags,
});
const read = (body: unknown) => undeliveredTag(body, "enquiry_id");

describe("undeliveredTag", () => {
  it.each(["hard_bounce", "soft_bounce", "blocked", "invalid_email", "error"])(
    "%s didn't arrive",
    (event) => {
      expect(read(report(event))).toBe("1");
    },
  );

  it.each([
    ["delivered", report("delivered")],
    ["late, but still being tried", report("deferred")],
    ["without our tag", report("hard_bounce", ["other"])],
    ["without tags", { event: "hard_bounce" }],
    ["not a report", "oops"],
    ["empty", undefined],
  ])("ignores one that is %s", (_what, body) => {
    expect(read(body)).toBeNull();
  });
});
