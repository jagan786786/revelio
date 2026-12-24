import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { calculateFairPrice, defaultFairPriceInput, getFairPrice } from "@/services/fairquote";
import { useCalculatorPage } from "@/features/calculator/hooks/use-calculator-page";

const mocks = vi.hoisted(() => ({ record: vi.fn(), error: vi.fn() }));
vi.mock("@/providers/price-history", () => ({ useRecordPriceCheck: () => mocks.record }));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  getFairPrice: vi.fn(),
}));

describe("useCalculatorPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("starts with the demo price and waits for a submission", () => {
    const { result } = renderHook(useCalculatorPage);
    expect(result.current.price).toEqual(calculateFairPrice());
    expect(getFairPrice).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it("records the submitted price and keeps it on a later failure", async () => {
    const values = { ...defaultFairPriceInput, ownerType: "company" as const };
    const next = calculateFairPrice(values);
    vi.mocked(getFairPrice)
      .mockResolvedValueOnce(next)
      .mockRejectedValueOnce(new Error("Unavailable"));
    const { result } = renderHook(useCalculatorPage);
    await act(() => result.current.handleCalculate(values));
    expect(getFairPrice).toHaveBeenCalledWith(values);
    expect(result.current.price).toEqual(next);
    expect(mocks.record).toHaveBeenCalledWith(next);
    await act(() => result.current.handleCalculate(defaultFairPriceInput));
    expect(result.current.price).toEqual(next);
    expect(result.current.updating).toBe(false);
    expect(mocks.error).toHaveBeenCalledWith("Unavailable");
    expect(mocks.record).toHaveBeenCalledTimes(1);
  });
});
