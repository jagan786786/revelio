import { expect, it } from "vitest";

import { searchHref } from "@/features/home/lib/budgets";

it("asks the cars page only for what was chosen", () => {
  expect(searchHref({ brand: "", budget: "any", name: "  " })).toBe("");
  expect(searchHref({ brand: "Tata", budget: "low", name: "" })).toBe("?brand=Tata&to=1000000");
  expect(searchHref({ brand: "", budget: "middle", name: " nexon ev " })).toBe(
    "?from=1000000&to=1500000&q=nexon+ev",
  );
});
