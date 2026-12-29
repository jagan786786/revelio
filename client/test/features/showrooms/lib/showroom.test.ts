import { expect, it } from "vitest";

import { fullAddress } from "@/features/showrooms/lib/showroom";

it("writes each part of an address once", () => {
  const at = { name: "Deccan Auto", area: "Gachibowli", pincode: "500032" };
  expect(fullAddress({ ...at, address: "Deccan Auto, Gachibowli, Hyderabad 500032" })).toBe(
    "Gachibowli, Hyderabad 500032",
  );
  expect(fullAddress({ ...at, address: "Plot 4, Old Mumbai Road" })).toBe(
    "Plot 4, Old Mumbai Road, Gachibowli, 500032",
  );
});
