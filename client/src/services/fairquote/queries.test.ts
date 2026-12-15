import { describe, expect, it } from "vitest";

import { apiMeQuery } from "./queries";

describe("apiMeQuery", () => {
  it("is cached per Clerk session and always re-checked", () => {
    expect(apiMeQuery("sess_a").queryKey).not.toEqual(apiMeQuery("sess_b").queryKey);
    expect(apiMeQuery("sess_a").staleTime).toBe(0);
  });
});
