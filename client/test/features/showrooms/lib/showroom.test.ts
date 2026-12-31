import { expect, it } from "vitest";

import { fullAddress, openAt } from "@/features/showrooms/lib/showroom";

it("writes each part of an address once", () => {
  const at = { name: "Deccan Auto", area: "Gachibowli", pincode: "500032" };
  expect(fullAddress({ ...at, address: "Deccan Auto, Gachibowli, Hyderabad 500032" })).toBe(
    "Gachibowli, Hyderabad 500032",
  );
  expect(fullAddress({ ...at, address: "Plot 4, Old Mumbai Road" })).toBe(
    "Plot 4, Old Mumbai Road, Gachibowli, 500032",
  );
});

it("doesn't call a showroom open or closed when its hours leave a doubt", () => {
  const noon = new Date("2026-12-28T12:00:00+05:30");
  expect(openAt({ openingHours: "Daily 9:30–19:30" }, noon)).toBe(true);
  expect(openAt({ openingHours: "Daily 14:00–19:30" }, noon)).toBe(false);
  expect(openAt({ openingHours: "Call before you come" }, noon)).toBeNull();
  expect(openAt({ openingHours: null }, noon)).toBeNull();
});
