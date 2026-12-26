import { describe, expect, it } from "vitest";

import { rankOffers } from "@/features/quote-requests/lib/state";
import type { QuoteRequest } from "@/services/fairquote";

const version = (payable: number, change: object = {}) => ({
  ...{ version: 1, charges: [], benefits: [], waitingDays: null, validUntil: "2027-01-04" },
  ...{ payable, createdAt: "2026-12-26T06:00:00Z", check: { overcharge: 0, missing: [] } },
  ...change,
});
const branch = (id: string, versions: object[], available = true) => ({
  ...{ id, showroomId: id, showroomName: id, area: "", available, versions },
});
const request = (branches: object[]) => ({ branches }) as unknown as QuoteRequest;
const ranked = (branches: object[]) =>
  rankOffers(request(branches), "2026-12-26").map(({ id, valid, lowest }) => ({
    id,
    valid,
    lowest,
  }));

describe("rankOffers", () => {
  it("puts the lowest first, then those who can't be chosen", () => {
    const result = ranked([
      branch("silent", []),
      branch("ran-out", [version(1, { validUntil: "2026-12-25" })]),
      branch("dear", [version(18), version(10)]), // its earlier price doesn't count
      branch("cheap", [version(17, { validUntil: "2026-12-26" })]),
      branch("gone", [version(2)], false),
    ]);
    expect(result.slice(0, 2)).toEqual([
      { id: "cheap", valid: true, lowest: true },
      { id: "dear", valid: true, lowest: false },
    ]);
    expect(result.slice(2).some((offer) => offer.valid || offer.lowest)).toBe(false);
  });

  it("doesn't call a price that leaves charges out the lowest, nor the only one", () => {
    const partial = branch("partial", [
      version(5, { check: { overcharge: 0, missing: ["Insurance"] } }),
    ]);
    const full = branch("full", [version(17)]);
    expect(ranked([partial, full]).some((offer) => offer.lowest)).toBe(false);
  });
});
