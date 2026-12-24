import { describe, expect, it } from "vitest";

import { buildJourney } from "@/features/dashboard/lib/journey";

const statuses = (facts: Parameters<typeof buildJourney>[0]) =>
  buildJourney(facts).map((step) => `${step.id}:${step.status}`);

describe("buildJourney", () => {
  it("starts with pricing as the one next step", () => {
    expect(statuses({ priced: false, audited: false, compared: false })).toEqual([
      "price:next",
      "audit:todo",
      "compare:todo",
      "negotiate:todo",
    ]);
  });

  it("points at the first open step even when a later one is done", () => {
    expect(statuses({ priced: true, audited: false, compared: true })).toEqual([
      "price:done",
      "audit:next",
      "compare:done",
      "negotiate:todo",
    ]);
  });

  it("marks the pack done once every earlier step is", () => {
    expect(statuses({ priced: true, audited: true, compared: true }).at(-1)).toBe("negotiate:done");
  });
});
