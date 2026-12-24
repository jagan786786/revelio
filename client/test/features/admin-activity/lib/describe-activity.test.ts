import { describe, expect, it } from "vitest";

import type { ActivityEntry } from "@/services/fairquote";
import { describeAction, describeDetails } from "@/features/admin-activity/lib/describe-activity";

const entry = (fields: Partial<ActivityEntry>): ActivityEntry => ({
  id: 1,
  by: "user_1",
  action: "price.corrected",
  entity: "price",
  entityId: "9",
  details: {},
  at: "2026-12-24T10:00:00Z",
  ...fields,
});

describe("describing activity", () => {
  it("shows a corrected price from and to, in rupees, with the reason", () => {
    const details = {
      variantId: "creta-sx-o",
      stateCode: "TG",
      fromPaise: 16_180_000,
      toPaise: 161_800_000,
      reason: "Missing zero",
    };
    expect(describeDetails(entry({ details }))).toBe(
      "creta-sx-o · TG · ₹1,61,800 to ₹16,18,000 · reason: Missing zero",
    );
  });

  it("shows an unknown action by its name rather than nothing", () => {
    expect(describeAction("quote.published")).toBe("Recorded a quote");
    expect(describeAction("quote.teleported")).toBe("quote.teleported");
  });

  it("never needs a buyer's details for an enquiry", () => {
    const enquiry = entry({
      entity: "enquiry",
      entityId: "ab12cd34-0000-4000-8000-000000000000",
      details: { reason: "no_answer" },
    });
    expect(describeDetails(enquiry)).toBe("ref AB12CD34 · reason: no answer");
  });
});
