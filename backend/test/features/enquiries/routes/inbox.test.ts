import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, call } = useHttpApp();
const enquiry = {
  showroomId: "near-motors",
  variantId: "thar-lx-4wd-at",
  buyerName: "Sai Krishna",
  phone: "98490 12345",
  preferredContact: "call",
  consent: true,
};
const sendEnquiry = (payload: object = enquiry, key = "enquiry-key-0001") =>
  call("POST", "/v1/enquiries", "user-token", payload, { "idempotency-key": key });

describe("consent and the admin inbox", () => {
  it("won't send an enquiry without consent to share contact details", async () => {
    await start();
    const { consent: _c, ...noConsent } = enquiry;
    const response = await sendEnquiry(noConsent);
    expect(response.statusCode).toBe(400);
    expect(JSON.stringify(response.json())).toContain("consent");
  });

  it("shows admins the enquiry with its consent time, and tells the buyer when it's passed on", async () => {
    await start();
    const { enquiry: sent } = (await sendEnquiry()).json<{ enquiry: { id: string } }>();

    const inbox = await call("GET", "/v1/admin/enquiries?status=new", "admin-token");
    const rows = inbox.json<{ data: { id: string; buyerName: string; consentedAt: string }[] }>()
      .data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: sent.id, buyerName: "Sai Krishna" });
    expect(rows[0]?.consentedAt).toMatch(/^\d{4}-/);

    const moved = await call("PATCH", `/v1/admin/enquiries/${sent.id}`, "admin-token", {
      status: "sent",
    });
    const movedBody = moved.json<{ status: string; statusChangedAt: string | null }>();
    expect(movedBody.status).toBe("sent");
    expect(movedBody.statusChangedAt).toMatch(/^\d{4}-/);
    expect(
      (await call("PATCH", `/v1/admin/enquiries/${sent.id}`, "admin-token", { status: "sent" }))
        .statusCode,
    ).toBe(409);
    expect(
      (await call("PATCH", `/v1/admin/enquiries/${sent.id}`, "admin-token", { status: "new" }))
        .statusCode,
    ).toBe(409); // only a closed one can be reopened

    const mine = (await call("GET", "/v1/notifications", "user-token")).json<{
      data: { kind: string; title: string; link: string }[];
      unreadCount: number;
    }>();
    expect(mine.unreadCount).toBe(1);
    expect(mine.data[0]).toMatchObject({ kind: "enquiry_update", link: "/settings?tab=enquiries" });
    expect(mine.data[0]?.title).toContain("has your enquiry");
  });

  it("respects a buyer who turned enquiry updates off", async () => {
    await start();
    await call("PUT", "/v1/me/notification-preferences", "user-token", {
      priceDrops: true,
      enquiryUpdates: false,
      weeklyDigest: false,
      whatsappTips: false,
    });
    const { enquiry: sent } = (await sendEnquiry()).json<{ enquiry: { id: string } }>();
    await call("PATCH", `/v1/admin/enquiries/${sent.id}`, "admin-token", { status: "closed" });
    expect((await call("GET", "/v1/notifications", "user-token")).json()).toMatchObject({
      unreadCount: 0,
    });
  });
});
