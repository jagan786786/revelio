import { expect, it } from "vitest";
import { isGstin } from "../../../../src/features/dealers/engine/gstin.js";

it.each(["27AAPFU0939F1ZV", "36ABCDE1234F1Z1"])("%s has the right check digit", (gstin) => {
  expect(isGstin(gstin)).toBe(true);
});
it.each([
  ["27AAPFU0939F1ZW", "another check digit"],
  ["27AAPFU0993F1ZV", "two digits swapped"],
  ["72AAPFU0939F1ZV", "another state"],
  ["27AAPFU0939F1Z", "too short"],
  ["", "nothing"],
])("%s isn't one: %s", (gstin) => {
  expect(isGstin(gstin)).toBe(false);
});
