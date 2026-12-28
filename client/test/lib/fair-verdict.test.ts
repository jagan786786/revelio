import { expect, it } from "vitest";

import { fairVerdict } from "@/lib/fair-verdict";

const fair = { fairLow: 1_000_000, fairHigh: 1_020_000, complete: true };

it.each([
  [990_000, "good", "₹10,000 below fair"],
  [1_000_000, "good", "Fair price"],
  [1_020_000, "good", "Fair price"],
  [1_021_500, "bad", "₹1,500 above fair"],
])("₹%i is %s: %s", (price, tone, text) => {
  expect(fairVerdict({ ...fair, price })).toEqual({ tone, text });
});

it("never calls a quote fair that leaves something out, however low it is", () => {
  const quote = { ...fair, price: 900_000, complete: false, missingCharges: ["insurance"] };
  expect(fairVerdict(quote)).toEqual({
    tone: "unknown",
    text: "Not the full price: leaves out insurance",
  });
});
