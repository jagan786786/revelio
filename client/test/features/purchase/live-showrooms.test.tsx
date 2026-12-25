/** With the live API, no page may show a sample dealer: not while loading, empty or failing. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ComparisonParams, QuoteCheck, SavedPriceCheck, Showroom } from "@/services/fairquote";

const api = vi.hoisted(() => ({ compare: vi.fn() }));
const buyer = vi.hoisted(() => ({
  history: [] as unknown[],
  quoteCheck: null as unknown,
}));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  isLiveApi: () => true,
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: () => [xuv] }),
  showroomComparisonQuery: (params: ComparisonParams) => ({
    queryKey: ["comparison", params],
    queryFn: () => api.compare(params),
    retry: false,
  }),
}));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: null }) }));
vi.mock("@/features/account", () => ({
  useAccount: () => ({ account: null }),
  RequirePermission: () => null,
}));
vi.mock("@/providers/price-history", () => ({
  usePriceHistory: () => ({ history: buyer.history }),
  useLatestCheck: () => buyer.history[0],
}));
vi.mock("@/providers/quote-check-provider", () => ({
  useQuoteCheck: () => ({ quoteCheck: buyer.quoteCheck }),
}));

import { DashboardPage } from "@/features/dashboard";
import { NegotiationPackPage } from "@/features/negotiation-pack";
import { getQuoteForVariant } from "@/services/fairquote";

/** In the live catalogue only: the demo has never heard of it. */
const xuv = { id: "xuv700-ax7", name: "Mahindra XUV700 AX7" };
const check: SavedPriceCheck = {
  id: "1",
  variantId: xuv.id,
  variantName: xuv.name,
  pincode: "500032",
  ownerType: "individual_additional",
  payment: "cash",
  fairLow: 25_00_000,
  fairHigh: 25_10_000,
  checkedAt: "2026-12-24T00:00:00.000Z",
};
const real: Showroom = {
  id: "real",
  name: "Real Motors",
  area: "Gachibowli",
  distanceKm: 3,
  price: 25_40_000,
  valuePrice: 25_00_000,
  adjustment: { quotedFor: "individual", lines: [{ label: "Road tax", difference: 30_500 }] },
  complete: true,
  badges: ["lowest_price"],
  confidence: "verified",
  verifiedDaysAgo: 1,
  highlights: [],
  history: [],
};
const partial: Showroom = { ...real, id: "p", name: "Partial Motors", price: 1, complete: false };
const SAMPLE_DEALERS = /Sri Venkateshwara|Deccan Auto|Metro Motors|Kukatpally/;

const show = (page: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NuqsTestingAdapter>{page}</NuqsTestingAdapter>
    </QueryClientProvider>,
  );
const noSampleDealer = () => {
  expect(document.body.textContent).not.toMatch(SAMPLE_DEALERS);
  const share = screen.queryByRole("link", { name: /WhatsApp/ })?.getAttribute("href") ?? "";
  expect(decodeURIComponent(share)).not.toMatch(SAMPLE_DEALERS);
};

beforeEach(() => {
  api.compare.mockReset();
  buyer.history = [check];
  const quote = getQuoteForVariant("thar-lx-4wd-at");
  const { variantId, pincode, ownerType, payment } = check;
  buyer.quoteCheck = {
    ...quote,
    fair: { ...quote.fair, variantId, pincode, ownerType, payment },
  } satisfies QuoteCheck;
});

describe.each([
  ["dashboard", <DashboardPage key="d" />],
  ["negotiation pack", <NegotiationPackPage key="n" />],
])("%s, live", (name, page) => {
  it("shows the lowest complete quote for the buyer's own purchase", async () => {
    api.compare.mockResolvedValue({ showrooms: [partial, real] });
    show(page);
    noSampleDealer();
    expect((await screen.findAllByText(/^Real Motors/)).length).toBeGreaterThan(0);
    expect(screen.queryByText("Partial Motors")).not.toBeInTheDocument();
    expect(screen.getAllByText("₹25.4 L").length).toBeGreaterThan(0); // what they pay, not the value
    const { variantId, pincode, ownerType, payment } = check;
    expect(api.compare).toHaveBeenCalledWith({
      variantId,
      pincode,
      ownerType,
      payment,
      radiusKm: 20,
    });
    noSampleDealer();
  });

  it.each([
    ["there are none", [], /No quotes within 20 km/],
    ["none is complete", [partial], /No complete quote yet/],
  ])("says so when %s", async (_, showrooms, message) => {
    api.compare.mockResolvedValue({ showrooms });
    show(page);
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    noSampleDealer();
  });

  it("says when prices didn't load, and tries again", async () => {
    api.compare.mockRejectedValueOnce(new Error("down"));
    api.compare.mockResolvedValue({ showrooms: [real] });
    show(page);
    const again = await screen.findByRole("button", { name: "Try again" });
    noSampleDealer();
    fireEvent.click(again);
    await waitFor(() => expect(screen.getAllByText(/^Real Motors/).length).toBeGreaterThan(0));
    if (name === "negotiation pack") {
      const share = screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href") ?? "";
      expect(decodeURIComponent(share)).toContain(
        "Lowest nearby: ₹25,40,000 · Real Motors (road tax adjusted for you)",
      );
    }
  });
});

it("makes no pack from a sample quote: it asks for the buyer's own", () => {
  buyer.quoteCheck = null;
  show(<NegotiationPackPage />);
  expect(screen.getByRole("link", { name: "Audit your quote" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /WhatsApp/ })).not.toBeInTheDocument();
  expect(api.compare).not.toHaveBeenCalled();
  noSampleDealer();
});

it("links to the audit with the whole purchase", () => {
  api.compare.mockResolvedValue({ showrooms: [] });
  show(<DashboardPage />);
  expect(screen.getByRole("link", { name: "Audit a quote for this car" })).toHaveAttribute(
    "href",
    "/quote-checker?car=xuv700-ax7&pincode=500032&buyer=individual_additional&payment=cash",
  );
});
