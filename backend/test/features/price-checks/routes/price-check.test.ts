import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, call } = useHttpApp();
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
