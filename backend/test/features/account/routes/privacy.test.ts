import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, call, context } = useHttpApp();
const check = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  payment: "loan",
  fairLowPaise: 18_20_000_00,
  fairHighPaise: 18_60_000_00,
};

describe("data rights", () => {
  function seed() {
    context().personalData.tables.enquiries = [
      { userId: "user_buyer", phone: "+919849012345" },
      { userId: "user_other", phone: "+919000000000" },
    ];
    context().personalData.tables.price_checks = [
      { userId: "user_buyer", variant_id: "thar-lx-4wd-at" },
    ];
  }

  it("gives a person a download of only their own data", async () => {
    await start();
    seed();
    const response = await call("GET", "/v1/me/data", "user-token");
    expect(response.headers["content-disposition"]).toMatch(/attachment/);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toMatchObject({
      userId: "user_buyer",
      records: {
        enquiries: [{ phone: "+919849012345" }],
        price_checks: [{ variant_id: "thar-lx-4wd-at" }],
      },
    });
    expect(response.body).not.toContain("+919000000000");
  });

  it("closing an account soft-deletes and blanks the person's rows, keeps others', locks sign-in", async () => {
    await start();
    seed();
    const response = await call("DELETE", "/v1/me", "user-token");
    expect(response.json()).toMatchObject({
      softDeleted: { enquiries: 1, price_checks: 1 },
      signInLocked: true,
    });
    expect(context().identity.locked).toEqual(["user_buyer"]);
    // Nothing removed: the row is still there, marked deleted, with no phone number.
    expect(context().personalData.tables.enquiries).toHaveLength(2);
    expect(context().personalData.tables.enquiries?.[0]).toMatchObject({
      phone: null,
      deletedAt: expect.any(String) as unknown,
    });
    expect(context().personalData.tables.enquiries?.[1]).toMatchObject({ phone: "+919000000000" });
    // Hidden from the person's export (read directly: their token is now refused).
    expect((await context().personalData.export("user_buyer")).enquiries).toEqual([]);
    // Safe to repeat.
    const again = await call("DELETE", "/v1/me", "user-token");
    expect(again.json()).toMatchObject({ softDeleted: { enquiries: 0, price_checks: 0 } });
  });

  it("refuses the closed account's still-valid sign-in token everywhere except closing again", async () => {
    await start();
    await call("PUT", "/v1/price-checks", "user-token", check);
    await call("DELETE", "/v1/me", "user-token");

    for (const [method, url, payload] of [
      ["GET", "/v1/price-checks", undefined],
      ["PUT", "/v1/price-checks", check],
      ["GET", "/v1/me", undefined],
      [
        "PUT",
        "/v1/me/notification-preferences",
        { priceDrops: true, enquiryUpdates: true, weeklyDigest: false, whatsappTips: false },
      ],
    ] as const) {
      const response = await call(method, url, "user-token", payload);
      expect(response.statusCode, `${method} ${url}`).toBe(403);
      expect(response.json<{ detail: string }>().detail).toBe("This account is closed.");
    }
    expect((await call("DELETE", "/v1/me", "user-token")).statusCode).toBe(200);
    expect((await call("GET", "/v1/price-checks", "other-token")).statusCode).toBe(200);
  });

  it("removes the details even if locking the sign-in fails (502, safe to retry)", async () => {
    await start();
    seed();
    context().identity.fail = true;
    const response = await call("DELETE", "/v1/me", "user-token");
    expect(response.statusCode).toBe(502);
    expect(context().personalData.tables.enquiries?.[0]).toMatchObject({ phone: null });
  });
});
