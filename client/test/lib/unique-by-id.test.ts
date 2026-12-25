import { expect, it } from "vitest";

import { uniqueById } from "@/lib/unique-by-id";

it("keeps the first of each, in order", () => {
  const items = [
    { id: "a", page: 1 },
    { id: "b", page: 1 },
    { id: "a", page: 2 },
    { id: "c", page: 2 },
  ];
  expect(uniqueById(items)).toEqual([items[0], items[1], items[3]]);
});
