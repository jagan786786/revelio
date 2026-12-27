import { beforeEach, describe, expect, it } from "vitest";

import { resetStorageOwnerForTests, setStorageOwner } from "@/lib/user-storage";
import { calculateFairPrice } from "@/services/fairquote/testing/sample-pricing";
import {
  HISTORY_LIMIT,
  resetWorkspaceCache,
  withPriceCheck,
  workspaceActions,
  workspaceSnapshot as readWorkspace,
  type Workspace,
} from "@/providers/workspace-store";

const empty: Workspace = { selection: null, history: [], comparedAt: null };
const now = new Date("2026-12-12T10:00:00Z");

describe("withPriceCheck", () => {
  it("saves the inputs as the current selection and the result at the top of the history", () => {
    const price = calculateFairPrice({ variantId: "creta-sx-o", payment: "cash" });
    const next = withPriceCheck(empty, price, now);

    expect(next.selection).toEqual({
      variantId: "creta-sx-o",
      pincode: price.pincode,
      ownerType: "individual",
      payment: "cash",
    });
    expect(next.history[0]).toMatchObject({
      variantName: "Hyundai Creta SX(O)",
      fairLow: price.fairLow,
      fairHigh: price.fairHigh,
      checkedAt: now.toISOString(),
    });
  });

  it("moves a repeated check to the top instead of listing it twice", () => {
    const thar = calculateFairPrice({ variantId: "thar-lx-4wd-at" });
    const nexon = calculateFairPrice({ variantId: "nexon-creative-plus" });
    let ws = withPriceCheck(empty, thar, now);
    ws = withPriceCheck(ws, nexon, now);
    ws = withPriceCheck(ws, thar, now);

    expect(ws.history.map((item) => item.variantId)).toEqual([
      "thar-lx-4wd-at",
      "nexon-creative-plus",
    ]);
  });

  it(`keeps only the latest ${String(HISTORY_LIMIT)} checks`, () => {
    let ws = empty;
    for (let index = 0; index < HISTORY_LIMIT + 3; index += 1) {
      const pincode = String(500_001 + index);
      ws = withPriceCheck(ws, calculateFairPrice({ pincode }), now);
    }
    expect(ws.history).toHaveLength(HISTORY_LIMIT);
    expect(ws.history[0]?.pincode).toBe(String(500_001 + HISTORY_LIMIT + 2));
  });
});

describe("workspaceActions", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageOwnerForTests();
    resetWorkspaceCache();
  });

  it("keeps the signed-in user's workspace across a reload", () => {
    setStorageOwner("user_alice");
    workspaceActions.recordPriceCheck(calculateFairPrice());
    workspaceActions.markCompared();
    resetWorkspaceCache();

    expect(readWorkspace().history).toHaveLength(1);
    expect(readWorkspace().comparedAt).toEqual(expect.any(String));
  });

  it("shows the next user an empty workspace and leaves nothing of the last one in storage", () => {
    setStorageOwner("user_alice");
    workspaceActions.recordPriceCheck(calculateFairPrice());

    setStorageOwner("user_bob");
    expect(readWorkspace().history).toHaveLength(0);
    expect(JSON.stringify(window.localStorage)).not.toContain("fairLow");
  });

  it("stores nothing while nobody is signed in", () => {
    workspaceActions.recordPriceCheck(calculateFairPrice());
    expect(window.localStorage.length).toBe(0);
  });
});
