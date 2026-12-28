import { expect, it } from "vitest";

import { backFrom, locationHref } from "@/features/place/lib/back";

const origin = "https://fairquote.example";

it("leads back to the page they came from", () => {
  const href = locationHref("/cars/creta-e");
  expect(href).toBe("/location?back=%2Fcars%2Fcreta-e");
  expect(backFrom(new URL(href, origin).search, origin)).toBe("/cars/creta-e");
  expect(locationHref("/")).toBe("/location");
});

it.each([
  ["another site", "?back=https://evil.example/x"],
  ["another site without its protocol", "?back=//evil.example/x"],
  ["the same with a backslash", "?back=/\\\\evil.example"],
  ["a script", "?back=javascript:alert(1)"],
  ["nothing", ""],
])("goes home for %s", (_what, search) => {
  expect(backFrom(search, origin)).toBe("/");
});
