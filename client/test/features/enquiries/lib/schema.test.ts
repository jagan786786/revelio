import { describe, expect, it } from "vitest";

import { enquirySchema } from "@/features/enquiries/lib/schema";

const valid = {
  buyerName: "Sai",
  phone: "98490 12345",
  preferredContact: "call",
  message: "",
  consent: true,
};

describe("enquirySchema", () => {
  it.each(["98490 12345", "+91 98490-12345", "09849012345"])("accepts %s", (phone) => {
    expect(enquirySchema.safeParse({ ...valid, phone }).success).toBe(true);
  });

  it.each(["12345", "58490 12345", "+1 415 555 0100"])("rejects %s", (phone) => {
    expect(enquirySchema.safeParse({ ...valid, phone }).success).toBe(false);
  });

  it("needs consent to share the name and number", () => {
    expect(enquirySchema.safeParse({ ...valid, consent: false }).success).toBe(false);
  });

  it("needs a name", () => {
    expect(enquirySchema.safeParse({ ...valid, buyerName: " " }).success).toBe(false);
  });
});
