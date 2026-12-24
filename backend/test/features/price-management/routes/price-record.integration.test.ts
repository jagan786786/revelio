import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const CAR = "thar-lx-4wd-at";
const PRICES = "/v1/admin/ex-showroom-prices";

const lakh = (value: number) => Math.round(value * 1_00_000 * 100);

type Version = {
  id: number;
  state: string;
  amountPaise: number;
  validFrom: string;
  validUntil: string | null;
  withdrawnReason: string | null;
  charges: { code: string; amountPaise: number }[];
};
type List = { data: Version[]; nextAfter: number | null };
type Refusal = { code: string; detail: string };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
/** A database for each test, so they pass alone and in any order. */
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const price = (effectiveFrom: string, amountPaise: number) => ({
  variantId: CAR,
  stateCode: "TG",
  amountPaise,
  effectiveFrom,
  source: "Mahindra price list",
});

const publish = async (path: string, body: object) => {
  const { status, body: saved } = await api.call<{ id: number }>("admin-token", "POST", path, body);
  expect(status, JSON.stringify(saved)).toBe(201);
  return saved.id;
};
const buyerSees = async () =>
  (
    await api.call<{ fixed: { lines: { component: string; amountPaise: number }[] } }>(
      "user-token",
      "GET",
      `/v1/fair-price?variantId=${CAR}&pincode=500084&asOf=${inDays(0)}`,
    )
  ).body.fixed.lines[0]?.amountPaise;

describe("prices", () => {
  it("asks for confirmation when an amount is far from the last one, then fixes it the same day", async () => {
    const typo = price(inDays(0), lakh(1.549));
    const refused = await api.call<Refusal>("admin-token", "POST", PRICES, typo);
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("unusual_amount");

    const wrong = await publish(PRICES, { ...typo, confirmUnusual: true });
    expect(await buyerSees()).toBe(lakh(1.549));

    const fixed = await publish(`${PRICES}/${wrong}/correct`, {
      amountPaise: lakh(15.49),
      source: "Mahindra price list",
      reason: "Typed a zero too few",
    });
    expect(await buyerSees()).toBe(lakh(15.49));

    const { body } = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=${CAR}`);
    expect(body.data.map((v) => [v.id, v.state])).toEqual([
      [fixed, "current"],
      [wrong, "withdrawn"],
      [expect.any(Number), "past"],
    ]);
    expect(body.data[1]?.withdrawnReason).toBe("Typed a zero too few");
  });

  it("asks about an odd correction of a car's first price too", async () => {
    const { body } = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=creta-sx-o`);
    const first = body.data[0]?.id;
    const refused = await api.call<Refusal>("admin-token", "POST", `${PRICES}/${first}/correct`, {
      amountPaise: lakh(1.618),
      source: "Hyundai price list",
      reason: "New list",
    });
    expect(refused.body.code).toBe("unusual_amount");
  });

  it("withdrawing brings the previous price back", async () => {
    const before = await buyerSees();
    const list = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=${CAR}`);
    const current = list.body.data.find((v) => v.state === "current");
    const upcoming = await publish(PRICES, price(inDays(5), lakh(15.99)));

    const withdrawn = await api.call<{ reopenedId: number }>(
      "admin-token",
      "POST",
      `${PRICES}/${upcoming}/withdraw`,
      { reason: "The rise was cancelled" },
    );
    expect(withdrawn.body.reopenedId).toBe(current?.id);
    const after = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=${CAR}`);
    expect(after.body.data.find((v) => v.id === current?.id)?.validUntil).toBeNull();
    expect(await buyerSees()).toBe(before);
  });

  it("refuses a mistyped year", async () => {
    const refused = await api.call<Refusal>(
      "admin-token",
      "POST",
      PRICES,
      price("2062-12-24", lakh(15.5)),
    );
    expect(refused.body.code).toBe("date_out_of_range");
  });

  it("lets one of two simultaneous corrections win", async () => {
    const id = await publish(PRICES, price(inDays(10), lakh(15.8)));
    const body = { amountPaise: lakh(15.7), source: "Price list", reason: "Wrong variant" };
    const both = await Promise.all([
      api.call<Refusal>("admin-token", "POST", `${PRICES}/${id}/correct`, body),
      api.call<Refusal>("admin-token", "POST", `${PRICES}/${id}/correct`, body),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});
