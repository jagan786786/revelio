import { apiMeQuery } from "@/services/fairquote/account/account.queries";
import { describe, expect, it } from "vitest";

describe("apiMeQuery", () => {
  it("is cached per Clerk session, and only briefly", () => {
    expect(apiMeQuery("sess_a").queryKey).not.toEqual(apiMeQuery("sess_b").queryKey);
    expect(apiMeQuery("sess_a").staleTime).toBeLessThanOrEqual(30_000);
  });
});
