import { expect, it } from "vitest";

import { sayPriced } from "@/features/about/lib/coverage";

const state = (name: string, carsPriced: number) => ({ code: name.slice(0, 2), name, carsPriced });

it("never makes the places with prices sound like more than they are", () => {
  expect(sayPriced([state("Odisha", 0)])).toMatch(/^We are checking the first prices now/);
  expect(sayPriced([state("Odisha", 0), state("Telangana", 1), state("Delhi", 3)])).toMatch(
    /^Checked prices so far: Telangana \(1 car\), Delhi \(3 cars\)\./,
  );
  expect(sayPriced([state("Delhi", 3)])).toBe("We have checked prices in all of them.");
});
