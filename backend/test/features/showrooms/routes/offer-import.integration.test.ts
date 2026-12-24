import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
/** A database for each test, so they pass alone and in any order. */
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Named = {
  total: number;
  items: { id: string | number; name?: string; showroomId?: string }[];
};
type Overview = Record<
  "oldQuotes" | "hiddenQuotes" | "showroomsWithoutQuote" | "carsWithoutPrice",
  Named
>;
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const admin = <T = Record<string, unknown>>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
) => api.call<T>("admin-token", method, `/v1/admin${path}`, body);
const overview = async () => (await admin<Overview>("GET", "/overview")).body;
const CAR = "thar-lx-4wd-at";

describe("old quotes", () => {
  it("warns admins first, then hides the quote from buyers", async () => {
    const seen = async () => {
      const path = `/v1/showrooms?variantId=${CAR}&pincode=500084&radiusKm=50`;
      const { body } = await api.call<{ data?: unknown }>("user-token", "GET", path);
      return JSON.stringify(body).includes('"id":"lakshmi-motors"');
    };
    const collect = (days: number) =>
      api.pool.query(
        "UPDATE showroom_offers SET collected_on = $1 WHERE showroom_id = 'lakshmi-motors'",
        [inDays(-days)],
      );
    const listed = (part: Named) => part.items.some((i) => i.showroomId === "lakshmi-motors");

    await collect(40);
    expect(listed((await overview()).oldQuotes)).toBe(true);
    expect(await seen()).toBe(true);
    await collect(46);
    expect(listed((await overview()).hiddenQuotes)).toBe(true);
    expect(await seen()).toBe(false);
    await collect(1);
  });
});

describe("importing quotes", () => {
  const lakh = (value: number) => Math.round(value * 1_00_000 * 100);
  const row = (showroomId: string, exShowroom = 15.25, effectiveFrom = inDays(1)) => ({
    showroomId,
    variantId: CAR,
    effectiveFrom,
    collectedOn: inDays(0),
    source: "dealer_quote",
    charges: [
      { code: "ex_showroom", amountPaise: lakh(exShowroom) },
      { code: "road_tax", amountPaise: lakh(2.5925) },
      { code: "registration", amountPaise: 60_000 },
      { code: "insurance", amountPaise: lakh(0.45) },
    ],
  });
  type Report = { saved: boolean; rows: { ok: boolean; problem: string; unusual: boolean }[] };
  const send = async (offers: object[], save: boolean, confirmUnusual = false) =>
    (await admin<Report>("POST", "/imports/showroom-offers", { offers, save, confirmUnusual }))
      .body;
  const count = async () =>
    (await api.pool.query<{ n: number }>("SELECT count(*)::int AS n FROM showroom_offers")).rows[0]
      ?.n;

  it("reports every bad row and saves nothing", async () => {
    const before = await count();
    const report = await send(
      [
        row("deccan-auto"),
        { showroomId: "Bad Id" },
        row("no-such-showroom"),
        row("city-motors", 1.525),
        row("deccan-auto"), // the same showroom, car and date again
      ],
      true,
    );
    expect(report.saved).toBe(false);
    expect(report.rows.map((r) => r.ok)).toEqual([true, false, false, false, false]);
    expect(report.rows.map((r) => r.unusual)).toEqual([false, false, false, true, false]);
    expect(await count()).toBe(before);
  });

  it("a check saves nothing; saving saves them all", async () => {
    const before = (await count()) ?? 0;
    const offers = [row("deccan-auto"), row("city-motors")];
    expect(await send(offers, false)).toMatchObject({
      saved: false,
      rows: [{ ok: true }, { ok: true }],
    });
    expect(await count()).toBe(before);
    expect((await send(offers, true)).saved).toBe(true);
    expect(await count()).toBe(before + 2);
  });

  it("two imports at once, in opposite orders, never deadlock", async () => {
    const showrooms = ["deccan-auto", "city-motors", "metro-motors", "kukatpally-auto"];
    const [a, b] = await Promise.all([
      send(
        showrooms.map((id) => row(id, 15.25, inDays(20))),
        true,
      ),
      send(
        [...showrooms].reverse().map((id) => row(id, 15.25, inDays(21))),
        true,
      ),
    ]);
    // Either both fit (20th then 21st) or the later-dated one went first and the other is told so.
    expect(a.saved || b.saved).toBe(true);
  });
});
