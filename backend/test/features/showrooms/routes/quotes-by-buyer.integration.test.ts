import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";
import type { OwnerType } from "../../../../src/shared/domain/purchase.js";

const QUOTES = "/v1/admin/showroom-offers";
const CAR = "thar-lx-4wd-at";
const lakh = (value: number) => Math.round(value * 1_00_000 * 100);

/** A database for each test, so they pass alone and in any order. */
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Listed = {
  showroom: { id: string };
  offer: { id: number; ownerType: OwnerType };
  adjustment: { quotedFor: OwnerType; lines: { code: string; quotedPaise: number }[] } | null;
  pricing: { payablePaise: number; overchargePaise: number };
  badges: string[];
  history: { payablePaise: number }[];
};
type Board = {
  total: number;
  priceRange: { lowestPaise: number; highestPaise: number };
  showrooms: Listed[];
};
const board = async (ownerType: OwnerType, sort = "price") => {
  const path = `/v1/showrooms?variantId=${CAR}&pincode=500084&ownerType=${ownerType}&sort=${sort}`;
  return (await api.call<Board>("", "GET", path)).body;
};
const at = (list: Board, showroomId: string) =>
  list.showrooms.find((row) => row.showroom.id === showroomId);

const quote = (ownerType: OwnerType, exShowroom = 15.25, day = 0) => ({
  showroomId: "deccan-auto",
  variantId: CAR,
  ownerType,
  effectiveFrom: inDays(day),
  collectedOn: inDays(0),
  source: "dealer_quote",
  charges: [
    { code: "ex_showroom", amountPaise: lakh(exShowroom) },
    { code: "road_tax", amountPaise: lakh(ownerType === "individual" ? 2.745 : 3.05) },
    { code: "road_safety_cess", amountPaise: 5_000_00 },
    { code: "registration", amountPaise: 600_00 },
    { code: "hsrp", amountPaise: 1_100_00 },
    { code: "smart_card", amountPaise: 200_00 },
    { code: "tcs", amountPaise: 15_250_00 },
    { code: "insurance", amountPaise: lakh(0.42) },
  ],
});
const record = async (body: object) => {
  const saved = await api.call<{ id: number; supersededId: number | null }>(
    "admin-token",
    "POST",
    QUOTES,
    body,
  );
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  return saved.body;
};

describe("showroom prices for each kind of buyer", () => {
  it("adds the higher road tax to first-car quotes for a second car and a company", async () => {
    const first = await board("individual");
    expect(first.showrooms.every((row) => row.adjustment === null)).toBe(true);
    for (const buyer of ["individual_additional", "company"] as const) {
      const theirs = await board(buyer);
      expect(theirs.total).toBe(first.total);
      for (const row of theirs.showrooms) {
        const same = at(first, row.showroom.id);
        // 20% instead of 18% of ₹15,25,000.
        expect(row.pricing.payablePaise).toBe((same?.pricing.payablePaise ?? 0) + 30_500_00);
        expect(row.pricing.overchargePaise).toBe(same?.pricing.overchargePaise);
        expect(row.adjustment).toMatchObject({
          quotedFor: "individual",
          lines: [{ code: "road_tax", quotedPaise: 2_74_500_00 }],
        });
        expect(row.history.at(-1)?.payablePaise).toBe(row.pricing.payablePaise);
      }
    }
  });

  it("the database orders, cuts and sums by the same amounts as the engine", async () => {
    await api.approve((await record(quote("company", 14.9))).id);
    for (const buyer of ["individual", "individual_additional", "company"] as const) {
      const list = await board(buyer);
      const paid = list.showrooms.map((row) => row.pricing.payablePaise);
      expect(paid).toEqual([...paid].sort((a, b) => a - b));
      expect(list.priceRange).toMatchObject({
        lowestPaise: Math.min(...paid),
        highestPaise: Math.max(...paid),
      });
      expect(list.showrooms[0]?.badges).toContain("lowest_price");
      const nearest = await board(buyer, "distance");
      expect(nearest.priceRange).toEqual(list.priceRange);
    }
  });

  it("shows a showroom's own quote for the buyer, once, next to its first-car quote", async () => {
    const before = await board("individual");
    const company = await record(quote("company", 15.1));
    expect(company.supersededId).toBeNull(); // the first-car quote stays
    expect(at(await board("company"), "deccan-auto")?.offer.ownerType).toBe("individual"); // not yet
    await api.approve(company.id);

    const forCompany = await board("company");
    expect(forCompany.total).toBe(before.total);
    expect(at(forCompany, "deccan-auto")).toMatchObject({
      offer: { id: company.id, ownerType: "company" },
      adjustment: null,
      history: [{}],
    });
    expect(at(await board("individual"), "deccan-auto")).toEqual(at(before, "deccan-auto"));
    // A second car is taxed like a company here, but the first-car quote comes first.
    expect(at(await board("individual_additional"), "deccan-auto")?.offer.ownerType).toBe(
      "individual",
    );
  });

  it("a showroom with only a company quote is still there for a first-car buyer, at 18%", async () => {
    await api.pool.query(
      `UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'test'
        WHERE showroom_id = 'deccan-auto'`,
    );
    await api.approve((await record(quote("company"))).id);
    expect(at(await board("individual"), "deccan-auto")).toMatchObject({
      adjustment: { quotedFor: "company" },
      pricing: { payablePaise: 18_63_650_00 }, // 18,21,650 fixed + 42,000 insurance
    });
  });

  it("replaces and reopens quotes of the same kind only", async () => {
    const first = await record(quote("company", 15.25, 1));
    const second = await record(quote("company", 15.2, 5));
    expect(second.supersededId).toBe(first.id);
    const correction = await api.call<{ id: number }>(
      "admin-token",
      "POST",
      `${QUOTES}/${String(second.id)}/correct`,
      { ...pick(quote("company", 15.15)), reason: "Typo" },
    );
    expect(correction.status, JSON.stringify(correction.body)).toBe(201);
    const list = await api.call<{ data: { id: number; ownerType: OwnerType }[] }>(
      "admin-token",
      "GET",
      `${QUOTES}?showroomId=deccan-auto`,
    );
    expect(list.body.data[0]).toMatchObject({ id: correction.body.id, ownerType: "company" });
    const withdrawn = await api.call<{ reopenedId: number }>(
      "admin-token",
      "POST",
      `${QUOTES}/${String(correction.body.id)}/withdraw`,
      { reason: "Not theirs" },
    );
    expect(withdrawn.body.reopenedId).toBe(first.id);
  });

  it("alerts only the buyers who would see the new quote", async () => {
    await api.pool.query(
      `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
       VALUES ('user_first', $1, '500084', 'individual', 'cash', 1, 2),
              ('user_second', $1, '500084', 'individual_additional', 'cash', 1, 2),
              ('user_company', $1, '500084', 'company', 'cash', 1, 2)`,
      [CAR],
    );
    const { id } = await record(quote("company"));
    await api.approve(id);
    api.outbox.wake();
    await api.outbox.idle();
    const { rows } = await api.pool.query<{ user_id: string }>(
      "SELECT user_id FROM notifications WHERE dedupe_key = $1",
      [`new_quote:${String(id)}`],
    );
    expect(rows.map((row) => row.user_id)).toEqual(["user_company"]);
  });
});

const pick = ({ collectedOn, source, charges }: ReturnType<typeof quote>) => ({
  collectedOn,
  source,
  charges,
});
