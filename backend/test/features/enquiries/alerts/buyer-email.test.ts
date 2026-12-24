import { describe, expect, it } from "vitest";
import type { Email } from "../../../../src/shared/email/email-sender.js";
import { BuyerEmail } from "../../../../src/features/enquiries/alerts/buyer-email.js";

const change = {
  enquiryId: "e1",
  userId: "u1",
  status: "sent",
  changedAt: "2026-12-24T10:00:00Z",
  showroomName: "Metro Motors",
  variantName: "Thar",
} as const;

function setUp({ wants = true, address }: { wants?: boolean; address: string | null }) {
  const sent: Email[] = [];
  const email = {
    send: (message: Email) => {
      sent.push(message);
      return Promise.resolve();
    },
  };
  const contacts = {
    findById: () => Promise.resolve(address === null ? null : { email: address }),
  };
  const buyer = new BuyerEmail(email, contacts, () => Promise.resolve(wants), "https://app.test");
  return { sent, buyer };
}

describe("BuyerEmail", () => {
  it("tells the buyer who has their enquiry, once per change", async () => {
    const { sent, buyer } = setUp({ address: "buyer@example.com" });
    await buyer.send(change);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: ["buyer@example.com"],
      idempotencyKey: "enquiry-e1-sent-2026-12-24T10:00:00Z",
    });
    expect(sent[0]?.text).toContain("Metro Motors");
  });

  it("sends nothing to someone who turned updates off, or whose account is gone", async () => {
    const off = setUp({ wants: false, address: "buyer@example.com" });
    await off.buyer.send(change);
    const gone = setUp({ address: null });
    await gone.buyer.send(change);
    expect([...off.sent, ...gone.sent]).toEqual([]);
  });
});
