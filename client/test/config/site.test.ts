import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { siteConfig } from "@/config/site";

it("doesn't promise more pincodes than there are", () => {
  const file = join(import.meta.dirname, "../../../backend/data/places/pincodes.csv");
  const [, ...places] = readFileSync(file, "utf8").trim().split("\n");
  expect(places.length).toBeGreaterThanOrEqual(siteConfig.pincodes);
  expect(places.length - siteConfig.pincodes).toBeLessThan(1_000);
});
