import { expect, it } from "vitest";

import { creditOf, LICENCES } from "@/lib/photo-credit";

it.each([
  ["cc-by-sa-4.0", "Photo: A. Person, CC BY-SA 4.0"],
  ["cc-by-2.0", "Photo: A. Person, CC BY 2.0"],
  ["permission", "Photo: A. Person, used with permission"],
  ["own", "Photo: A. Person"],
] as const)("%s", (licence, credit) => {
  expect(creditOf({ author: "A. Person", licence })).toBe(credit);
});

it("leads to the licence's own page", () => {
  expect(LICENCES["cc-by-sa-3.0"].url).toBe("https://creativecommons.org/licenses/by-sa/3.0/");
});
