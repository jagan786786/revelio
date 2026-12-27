import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FairPriceInput, QuoteCheck } from "@/services/fairquote";

const api = vi.hoisted(() => ({ template: vi.fn(), audit: vi.fn(), save: vi.fn() }));
const settings = vi.hoisted(() => ({ account: null as object | null }));
const checks = vi.hoisted(() => ({ latest: undefined as object | undefined }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  auditQuote: api.audit,
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: () => [{ id: "thar-lx-4wd-at" }] }),
  quoteTemplateQuery: (input: FairPriceInput) => ({
    queryKey: ["template", input],
    queryFn: () => api.template(input),
    retry: false,
  }),
}));
vi.mock("@/features/account", () => ({ useAccount: () => settings }));
vi.mock("@/providers/price-history", () => ({ useLatestCheck: () => checks.latest }));
vi.mock("@/providers/quote-check-provider", () => ({
  useQuoteCheck: () => ({ saveQuoteCheck: api.save }),
}));

import { getQuoteForVariant } from "@/services/fairquote/testing/sample-pricing";
import { useQuoteChecker } from "@/features/quote-checker/hooks/use-quote-checker";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
let client: QueryClient;
const buying = { pincode: "560034", ownerType: "individual", payment: "cash" };

describe("useQuoteChecker", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    checks.latest = undefined;
    client = new QueryClient();
    window.scrollTo = vi.fn() as never;
    settings.account = { preferences: { buying } };
    api.template.mockImplementation((input: FairPriceInput) =>
      Promise.resolve(getQuoteForVariant(input.variantId, input)),
    );
  });

  it("asks for the buyer's own place and payment, and again when they change it", async () => {
    const { result } = renderHook(useQuoteChecker, { wrapper });
    await waitFor(() => expect(result.current.confirming).toBe(false));
    expect(api.template).toHaveBeenLastCalledWith(expect.objectContaining(buying));

    act(() => result.current.changePurchase({ payment: "loan" }));
    await waitFor(() => expect(result.current.confirming).toBe(false));
    expect(api.template).toHaveBeenLastCalledWith(
      expect.objectContaining({ pincode: "560034", payment: "loan" }),
    );
  });

  it("starts with the latest price check, even one that loads late from another device", async () => {
    const { result, rerender } = renderHook(useQuoteChecker, { wrapper });
    const purchase = { pincode: "500032", ownerType: "company", payment: "loan" };
    checks.latest = { ...purchase, variantId: "creta-sx-o", variantName: "Creta" };
    rerender();
    await waitFor(() => expect(result.current.confirming).toBe(false));
    expect(result.current.state.quote.fair).toMatchObject({
      ...{ ...purchase, variantId: "creta-sx-o" },
      pincode: "560034", // where they said they are, not where the check was
    });
  });

  it("doesn't let settings that load late undo a choice", async () => {
    settings.account = null;
    const { result, rerender } = renderHook(useQuoteChecker, { wrapper });
    act(() => result.current.changePurchase({ ownerType: "company" }));
    settings.account = { preferences: { buying } };
    rerender();
    expect(result.current.state.quote.fair.ownerType).toBe("company");
    // …while the fields they left alone still get their saved values.
    expect(result.current.state.quote.fair).toMatchObject({ pincode: "560034", payment: "cash" });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.template).toHaveBeenLastCalledWith(
      expect.objectContaining({ ownerType: "company", pincode: "560034", payment: "cash" }),
    );
  });

  it("a link names some fields; saved settings that load later fill in only the others", async () => {
    settings.account = null;
    const { result, rerender } = renderHook(useQuoteChecker, { wrapper });
    act(() => result.current.startWith({ variantId: "creta-sx-o", payment: "loan" }));
    settings.account = { preferences: { buying } };
    rerender();
    expect(result.current.state.quote.fair).toMatchObject({
      variantId: "creta-sx-o",
      payment: "loan",
      pincode: "560034",
    });
  });

  it("has nothing to show until the API's own amounts are here", async () => {
    let answer: (quote: QuoteCheck) => void = () => undefined;
    api.template.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(useQuoteChecker, { wrapper });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(api.template).toHaveBeenCalled());
    const { variantId, pincode, ownerType, payment } = result.current.state.quote.fair;
    await act(async () => answer(getQuoteForVariant(variantId, { pincode, ownerType, payment })));
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it("neither shows nor saves an audit of a quote that has changed since", async () => {
    let answer: (quote: QuoteCheck) => void = () => undefined;
    api.audit.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(useQuoteChecker, { wrapper });
    await waitFor(() => expect(result.current.confirming).toBe(false));

    const submitted = result.current.state.quote;
    act(() => result.current.handleConfirm());
    act(() => result.current.changePurchase({ ownerType: "company" }));
    await act(async () => answer(submitted));
    expect(api.save).not.toHaveBeenCalled();
    expect(result.current.state.stage).toBe("entry");
    expect(result.current.state.quote.fair.ownerType).toBe("company");
  });

  it("says when the prices didn't load, and tries again", async () => {
    let covered = false;
    api.template.mockImplementation((input: FairPriceInput) =>
      covered
        ? Promise.resolve(getQuoteForVariant(input.variantId, input))
        : Promise.reject(new Error("We don't cover pincode 560034 yet.")),
    );
    const { result } = renderHook(useQuoteChecker, { wrapper });
    await waitFor(() => expect(result.current.problem?.message).toMatch(/don't cover/));
    covered = true;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.problem).toBeNull());
    await waitFor(() => expect(result.current.confirming).toBe(false));
  });
});
