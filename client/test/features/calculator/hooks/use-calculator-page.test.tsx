import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { calculateFairPrice, defaultFairPriceInput, getFairPrice } from "@/services/fairquote";
import { useCalculatorPage } from "@/features/calculator/hooks/use-calculator-page";

const mocks = vi.hoisted(() => ({ record: vi.fn(), live: false }));
vi.mock("@/providers/price-history", () => ({ useRecordPriceCheck: () => mocks.record }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  getFairPrice: vi.fn(),
  isLiveApi: () => mocks.live,
}));

describe("useCalculatorPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.live = false;
  });

  it("starts with the demo price and waits for a submission", () => {
    const { result } = renderHook(useCalculatorPage);
    expect(result.current.price).toEqual(calculateFairPrice());
    expect(getFairPrice).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it("shows no price of its own when live", () => {
    mocks.live = true;
    expect(renderHook(useCalculatorPage).result.current.price).toBeNull();
  });

  it("records the submitted price; a later failure is shown in its place, and can be retried", async () => {
    const values = { ...defaultFairPriceInput, ownerType: "company" as const };
    const next = calculateFairPrice(values);
    vi.mocked(getFairPrice)
      .mockResolvedValueOnce(next)
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockResolvedValueOnce(next);
    const { result } = renderHook(useCalculatorPage);
    await act(() => result.current.handleCalculate(values));
    expect(getFairPrice).toHaveBeenCalledWith(values);
    expect(result.current.price).toEqual(next);
    expect(mocks.record).toHaveBeenCalledWith(next);

    await act(() => result.current.handleCalculate(defaultFairPriceInput));
    expect(result.current.price).toBeNull(); // it answered another question
    expect(result.current.updating).toBe(false);
    expect(result.current.problem?.message).toBe("Unavailable");
    expect(mocks.record).toHaveBeenCalledTimes(1);

    await act(async () => result.current.retry());
    expect(getFairPrice).toHaveBeenLastCalledWith(defaultFairPriceInput);
    expect(result.current.problem).toBeNull();
    expect(result.current.price).toEqual(next);
  });
});
