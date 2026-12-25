import { headersOf, recordingFetch } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { expect, it } from "vitest";

it("sends an enquiry with its Idempotency-Key and the buyer's token", async () => {
  const { calls, fetchImpl } = recordingFetch(
    {
      enquiry: { id: "ab12cd34-0000-4000-8000-000000000000" },
      showroom: { name: "Metro Motors" },
      contactLinks: { call: "tel:+914012345678", whatsapp: null, email: null },
    },
    201,
  );
  const api = createLiveApi("https://api.test", fetchImpl, () => Promise.resolve("user-token"));
  const receipt = await api.sendEnquiry(
    {
      showroomId: "metro-motors",
      variantId: "thar-lx-4wd-at",
      offerId: 42,
      buyerName: "Sai",
      phone: "9849012345",
      preferredContact: "call",
      message: null,
    },
    "click-0001-abcd",
  );
  expect(calls[0]?.init?.method).toBe("POST");
  expect(headersOf(calls[0]?.init)).toMatchObject({
    "idempotency-key": "click-0001-abcd",
    authorization: "Bearer user-token",
    "content-type": "application/json",
  });
  expect(receipt).toMatchObject({ reference: "AB12CD34", showroomName: "Metro Motors" });
});

it("moves an enquiry with PATCH", async () => {
  const patch = recordingFetch({
    id: "e1",
    showroomId: "s",
    showroomName: "Metro Motors",
    variantId: "v",
    variantName: "Thar",
    preferredContact: "call",
    message: null,
    status: "sent",
    createdAt: "2026-12-22T10:00:00Z",
    buyerName: "Sai",
    phone: "+919849012345",
    consentedAt: "2026-12-22T10:00:00Z",
    statusChangedAt: "2026-12-22T11:00:00Z",
    showroomContact: { phone: "+914012345678", whatsapp: null, email: null, unconfirmed: [] },
  });
  const admin = createLiveApi("https://api.test", patch.fetchImpl);
  const moved = await admin.setEnquiryStatus("e1", "sent");
  expect(patch.calls[0]?.init?.method).toBe("PATCH");
  expect(JSON.parse(String(patch.calls[0]?.init?.body))).toEqual({
    status: "sent",
    reason: null,
  });
  expect(moved).toMatchObject({ status: "sent", buyerName: "Sai" });
});
