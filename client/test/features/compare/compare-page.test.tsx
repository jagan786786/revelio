import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { FairPriceInput, Showroom, ShowroomComparison } from "@/services/fairquote";
import { cars, defaultFairPriceInput } from "@/services/fairquote/testing/sample-pricing";
import { getSampleComparison, priceRangeOf } from "@/services/fairquote/testing/sample-showrooms";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

import { CompareView } from "@/features/compare/components/compare-view";
import { ComparePage } from "@/features/compare/compare-page";
import type { ComparePageState } from "@/features/compare/hooks/use-compare-page";
import { summarizeShowrooms } from "@/features/compare/lib/summarize-showrooms";

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: () => cars }),
  showroomComparisonQuery: (params: FairPriceInput & { radiusKm: number }) => ({
    queryKey: ["comparison", params],
    queryFn: () => getSampleComparison(params),
  }),
}));
vi.mock("@/features/account", () => ({
  useAccount: () => ({ isLoaded: true, account: null }),
  RequirePermission: ({ children }: { children: ReactNode }) => children,
}));

/** The same board with other showrooms, and totals to match. */
const withShowrooms = (data: ShowroomComparison, showrooms: Showroom[]): ShowroomComparison => ({
  ...data,
  showrooms,
  total: showrooms.length,
  priceRange: priceRangeOf(showrooms),
});

const noop = () => undefined;
/** What the hook would give the view for this board; null while it loads. */
const staticState = (data: ShowroomComparison | null): ComparePageState => ({
  filters: {
    purchase: defaultFairPriceInput,
    radiusKm: 20,
    setPurchase: noop,
    setRadiusKm: noop,
    view: "list",
    setView: noop,
    offerId: null,
  },
  variants: cars,
  data,
  loading: data === null,
  summary: summarizeShowrooms(data),
  alerted: null,
  problem: null,
  refreshing: false,
  retry: noop,
  expanded: null,
  toggle: noop,
  openInList: noop,
});

const show = (view: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{view}</QueryClientProvider>);

describe("ComparePage", () => {
  it("shows a loading skeleton, not an empty board, before live prices arrive", () => {
    show(<CompareView state={staticState(null)} />);
    expect(screen.getByText("Loading showroom prices…")).toBeInTheDocument();
    expect(screen.queryByText("No showrooms in this radius")).not.toBeInTheDocument();
  });

  it("lists the showrooms, with no loading state", async () => {
    const initialData = getSampleComparison();
    show(<CompareView state={staticState(initialData)} />);

    expect(
      screen.getByText(`${initialData.showrooms.length} showrooms near you`),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: initialData.showrooms[0]!.name }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("sums up the board in tiles: lowest price, spread and verified quotes", async () => {
    const initialData = getSampleComparison();
    show(<CompareView state={staticState(initialData)} />);
    const verified = initialData.showrooms.filter((s) => s.confidence === "verified").length;

    expect(screen.getByText("Lowest price")).toBeInTheDocument();
    expect(screen.getByText("Price spread")).toBeInTheDocument();
    expect(
      screen.getByText(`${String(verified)} of ${String(initialData.showrooms.length)}`),
    ).toBeInTheDocument();
  });

  it("uses the singular for a single showroom", async () => {
    const data = getSampleComparison();
    show(<CompareView state={staticState(withShowrooms(data, data.showrooms.slice(0, 1)))} />);
    expect(screen.getByText("1 showroom near you")).toBeInTheDocument();
  });

  it("reads the filters from the URL and fetches that board (connected page)", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NuqsTestingAdapter searchParams="?radius=5&car=thar-lx-4wd-at&pincode=500084">
          <ComparePage />
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/Within 5 km of/)).toBeInTheDocument();
  });

  it("prices the purchase in the link, and lets the buyer change it", async () => {
    const onUrlUpdate = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NuqsTestingAdapter
          searchParams="?car=creta-sx-o&pincode=500084&buyer=company&payment=cash"
          onUrlUpdate={onUrlUpdate}
        >
          <ComparePage />
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/Creta.*lowest price first/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Company" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Cash" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Second car" }));
    await waitFor(() =>
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ queryString: expect.stringContaining("individual_additional") }),
      ),
    );
  });

  describe("labels", () => {
    // As the API ranks the seeded Thar: lowest price first, incomplete last.
    const board = async (): Promise<Showroom[]> => {
      const [one] = getSampleComparison().showrooms;
      const base = { ...one!, highlights: [], valuePrice: 0, badges: [] };
      return [
        { ...base, id: "k", name: "Kukatpally Auto", price: 18_36_600, valuePrice: 18_36_600 },
        { ...base, id: "m", name: "Metro Motors", price: 18_42_200, valuePrice: 18_30_000 },
        { ...base, id: "p", name: "Partial Motors", price: 15_65_000, complete: false },
      ].map((showroom, index) => ({
        ...showroom,
        badges: index === 0 ? ["lowest_price"] : index === 1 ? ["best_value"] : [],
      }));
    };
    const row = (name: string) => screen.getByRole("heading", { name }).closest("li")!;

    it("say who asks for the least, who is the best value, and which quote isn't whole", async () => {
      const showrooms = await board();
      const data = withShowrooms(getSampleComparison(), showrooms);
      show(<CompareView state={staticState(data)} />);

      expect(within(row("Kukatpally Auto")).getByText("LOWEST PRICE")).toBeInTheDocument();
      const metro = within(row("Metro Motors"));
      expect(metro.getByText("Best value with extras")).toBeInTheDocument();
      expect(metro.getByText("+₹5,600 vs lowest")).toBeInTheDocument();
      expect(within(row("Partial Motors")).getByText("Incomplete quote")).toBeInTheDocument();
      expect(screen.getAllByText("LOWEST PRICE")).toHaveLength(1);
      expect(screen.getByText("₹5,600")).toBeInTheDocument(); // the spread
    });

    it("say when a price was worked out from a quote for another kind of buyer", async () => {
      const [one, two] = await board();
      const lines = [{ label: "Road tax (lifetime)", difference: 30_500 }];
      const adjusted: Showroom = { ...one!, adjustment: { quotedFor: "individual", lines } };
      const data = withShowrooms(getSampleComparison(), [adjusted, two!]);
      show(<CompareView state={staticState(data)} />);
      const text =
        "Quoted for a first car. Road tax (lifetime): ₹30,500 more for you, already in this price.";
      expect(within(row(one!.name)).getByText(text)).toBeInTheDocument();
      expect(within(row(two!.name)).queryByText(/Quoted for/)).not.toBeInTheDocument();
    });

    it("say that the list is cut, and give the range over all of it", async () => {
      const data = {
        ...withShowrooms(getSampleComparison(), await board()),
        total: 51,
        priceRange: { completeQuotes: 50, lowest: 18_36_600, highest: 20_36_600 },
      };
      show(<CompareView state={staticState(data)} />);
      expect(screen.getByText("51 showrooms near you")).toBeInTheDocument();
      expect(screen.getByText(/the first 3 of 51/)).toBeInTheDocument();
      expect(screen.getByText("₹2,00,000")).toBeInTheDocument(); // the dearest isn't listed
      expect(screen.getByText("Lowest to highest of 50 complete quotes")).toBeInTheDocument();
    });

    it("say where a quote came from and when it was collected", async () => {
      const [one] = await board();
      const sourced = { ...one!, source: "mystery_shop", collectedOn: "2026-12-20" } as const;
      const data = withShowrooms(getSampleComparison(), [sourced]);
      show(<CompareView state={staticState(data)} />);
      expect(
        screen.getByText("Price given to our visitor, collected 20 Dec 2026"),
      ).toBeInTheDocument();
    });

    it("say so when no quote is complete", async () => {
      const showrooms = (await board()).slice(2);
      const data = withShowrooms(getSampleComparison(), showrooms);
      show(<CompareView state={staticState(data)} />);
      expect(screen.getByText("No complete quote yet")).toBeInTheDocument();
      expect(screen.queryByText("LOWEST PRICE")).not.toBeInTheDocument();
    });
  });
});
