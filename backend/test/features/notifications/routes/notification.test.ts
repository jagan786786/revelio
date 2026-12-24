import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, call, context } = useHttpApp();

describe("new-quote notifications", () => {
  const offer = {
    showroomId: "near-motors",
    variantId: "thar-lx-4wd-at",
    effectiveFrom: "2026-12-20",
    source: "dealer_quote",
    collectedOn: "2026-12-11",
    charges: [
      { code: "ex_showroom", amountPaise: 15_25_000_00 },
      { code: "road_tax", amountPaise: 2_74_500_00 },
      { code: "registration", amountPaise: 3_500_00 },
      { code: "insurance", amountPaise: 42_000_00 },
    ],
  };

  it("a recorded quote alerts nobody: it waits for a reviewer", async () => {
    await start();
    expect((await call("POST", "/v1/admin/showroom-offers", "admin-token", offer)).statusCode).toBe(
      201,
    );
    expect((await call("GET", "/v1/notifications", "user-token")).json()).toMatchObject({
      unreadCount: 0,
    });
  });

  it("lists mine only, and marks read", async () => {
    await start();
    await context().notificationService.quotePublished({
      offerId: 1,
      showroomId: "near-motors",
      variantId: "thar-lx-4wd-at",
    });
    const mine = (await call("GET", "/v1/notifications", "user-token")).json<{
      data: { id: string; kind: string; link: string }[];
    }>();
    expect(mine.data[0]).toMatchObject({ kind: "new_quote" });
    expect((await call("GET", "/v1/notifications", "other-token")).json()).toMatchObject({
      unreadCount: 0,
    });

    await call("POST", "/v1/notifications/read", "user-token", {});
    expect((await call("GET", "/v1/notifications", "user-token")).json()).toMatchObject({
      unreadCount: 0,
    });
  });

  it("stays quiet for a buyer who turned price alerts off", async () => {
    await start();
    await call("PUT", "/v1/me/notification-preferences", "user-token", {
      priceDrops: false,
      enquiryUpdates: true,
      weeklyDigest: false,
      whatsappTips: false,
    });
    await context().notificationService.quotePublished({ ...offer, offerId: 1 });
    expect((await call("GET", "/v1/notifications", "user-token")).json()).toMatchObject({
      unreadCount: 0,
    });
    expect(
      (await call("GET", "/v1/me/notification-preferences", "user-token")).json(),
    ).toMatchObject({
      priceDrops: false,
    });
  });
});
