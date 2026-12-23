/**
 * HTTP tests for the admin catalogue and inbox, price-check history, notifications and data
 * rights, through the whole app (access control, validation, services, observers).
 */
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import type {
  FakeIdentityProvider,
  InMemoryPersonalDataStore,
} from "./features/account/testing/in-memory-personal-data-store.js";
import { bearer, createTestApp } from "./testing/test-app.js";

let app: FastifyInstance;
let personalData: InMemoryPersonalDataStore;
let identity: FakeIdentityProvider;

async function start() {
  ({ app, personalData, identity } = await createTestApp());
}

afterEach(async () => {
  await app.close();
});

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
const call = (method: Method, url: string, token: string, payload?: unknown, headers = {}) =>
  app.inject({
    method,
    url,
    headers: { ...bearer(token), ...headers },
    payload: payload as object,
  });

const showroom = {
  brand: "Mahindra",
  name: "Metro Motors",
  address: "Plot 12, Miyapur X Roads",
  area: "Miyapur",
  pincode: "500084",
  phone: "040 2345 6789",
  whatsapp: "98490 12345",
  email: "",
  website: "",
  openingHours: "9:30–19:30",
};

describe("admin catalogue", () => {
  it("adds a showroom with an id from its name and area, placed at the pincode's centre", async () => {
    await start();
    const created = await call("POST", "/v1/admin/showrooms", "admin-token", showroom);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      id: "metro-motors-miyapur",
      phone: "+914023456789",
      whatsapp: "+919849012345",
      email: null,
      latitude: 17.46,
      isActive: true,
    });
    expect((await call("POST", "/v1/admin/showrooms", "admin-token", showroom)).statusCode).toBe(
      409,
    );

    const list = await call("GET", "/v1/admin/showrooms", "admin-token");
    expect(list.headers["cache-control"]).toBe("private, no-store");
    expect(list.json<{ data: { id: string }[] }>().data.map((s) => s.id)).toEqual([
      "metro-motors-miyapur",
    ]);
  });

  it("edits and deactivates a showroom; unknown ids and pincodes are explained", async () => {
    await start();
    await call("POST", "/v1/admin/showrooms", "admin-token", showroom);
    const edited = await call("PUT", "/v1/admin/showrooms/metro-motors-miyapur", "admin-token", {
      ...showroom,
      isActive: false,
    });
    expect(edited.json()).toMatchObject({ isActive: false });
    expect(
      (await call("PUT", "/v1/admin/showrooms/nowhere", "admin-token", showroom)).statusCode,
    ).toBe(404);
    const badPin = await call("POST", "/v1/admin/showrooms", "admin-token", {
      ...showroom,
      pincode: "110001",
    });
    expect(badPin.json()).toMatchObject({ code: "unknown_pincode" });
  });

  it("rejects bad contact details with the field named", async () => {
    await start();
    const response = await call("POST", "/v1/admin/showrooms", "admin-token", {
      ...showroom,
      phone: "12",
      website: "http://insecure.example",
    });
    expect(response.statusCode).toBe(400);
    const paths = response.json<{ errors: { path: string }[] }>().errors.map((e) => e.path);
    expect(paths).toEqual(expect.arrayContaining(["phone", "website"]));
  });

  it("adds a car once", async () => {
    await start();
    const car = {
      brand: "Mahindra",
      model: "Thar Roxx",
      name: "MX1",
      fuel: "diesel",
      transmission: "manual",
    };
    const created = await call("POST", "/v1/admin/variants", "admin-token", car);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ id: "thar-roxx-mx1" });
    expect((await call("POST", "/v1/admin/variants", "admin-token", car)).statusCode).toBe(409);
  });
});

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

const check = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  payment: "loan",
  fairLowPaise: 18_20_000_00,
  fairHighPaise: 18_60_000_00,
};

describe("price-check history", () => {
  it("keeps one record per set of inputs, for its owner only", async () => {
    await start();
    expect((await call("PUT", "/v1/price-checks", "user-token", check)).statusCode).toBe(200);
    await call("PUT", "/v1/price-checks", "user-token", { ...check, fairLowPaise: 18_10_000_00 });

    const mine = (await call("GET", "/v1/price-checks", "user-token")).json<{ data: unknown[] }>();
    expect(mine.data).toEqual([
      expect.objectContaining({
        variantName: "Mahindra Thar LX 4WD AT",
        fairLowPaise: 18_10_000_00,
      }),
    ]);
    expect((await call("GET", "/v1/price-checks", "other-token")).json()).toEqual({ data: [] });

    expect((await call("DELETE", "/v1/price-checks", "user-token")).statusCode).toBe(204);
    expect((await call("GET", "/v1/price-checks", "user-token")).json()).toEqual({ data: [] });
  });

  it("refuses unknown cars and impossible ranges", async () => {
    await start();
    expect(
      (await call("PUT", "/v1/price-checks", "user-token", { ...check, variantId: "no-such-car" }))
        .statusCode,
    ).toBe(422);
    expect(
      (await call("PUT", "/v1/price-checks", "user-token", { ...check, fairHighPaise: 1 }))
        .statusCode,
    ).toBe(400);
  });
});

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

  it("tells buyers who priced the car nearby, and marks read", async () => {
    await start();
    expect((await call("POST", "/v1/admin/showroom-offers", "admin-token", offer)).statusCode).toBe(
      201,
    );

    const mine = (await call("GET", "/v1/notifications", "user-token")).json<{
      data: { id: string; kind: string; link: string }[];
      unreadCount: number;
    }>();
    expect(mine.data[0]).toMatchObject({ kind: "new_quote", link: "/compare?car=thar-lx-4wd-at" });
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
    await call("POST", "/v1/admin/showroom-offers", "admin-token", offer);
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

describe("data rights", () => {
  function seed() {
    personalData.tables.enquiries = [
      { userId: "user_buyer", phone: "+919849012345" },
      { userId: "user_other", phone: "+919000000000" },
    ];
    personalData.tables.price_checks = [{ userId: "user_buyer", variant_id: "thar-lx-4wd-at" }];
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
    expect(identity.locked).toEqual(["user_buyer"]);
    // Nothing removed: the row is still there, marked deleted, with no phone number.
    expect(personalData.tables.enquiries).toHaveLength(2);
    expect(personalData.tables.enquiries?.[0]).toMatchObject({
      phone: null,
      deletedAt: expect.any(String) as unknown,
    });
    expect(personalData.tables.enquiries?.[1]).toMatchObject({ phone: "+919000000000" });
    // Hidden from the person's export (read directly: their token is now refused).
    expect((await personalData.export("user_buyer")).enquiries).toEqual([]);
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
    identity.fail = true;
    const response = await call("DELETE", "/v1/me", "user-token");
    expect(response.statusCode).toBe(502);
    expect(personalData.tables.enquiries?.[0]).toMatchObject({ phone: null });
  });
});
