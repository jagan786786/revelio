/** The Showrooms page: alert links, empty places and outages. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ComparisonParams, OfferStatus, Showroom } from "@/services/fairquote";

const api = vi.hoisted(() => ({ compare: vi.fn(), status: vi.fn() }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: () => [thar] }),
  statesQuery: () => ({ queryKey: ["states"], queryFn: () => states }),
  coverageQuery: () => ({ queryKey: ["coverage"], queryFn: () => coverage }),
  offerStatusQuery: (id: number) => ({ queryKey: ["status", id], queryFn: () => api.status(id) }),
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
vi.mock("@/features/enquiries", () => ({ ContactShowroom: () => null }));

import { ComparePage } from "@/features/compare/compare-page";
import { FairQuoteApiError } from "@/services/fairquote";
import { priceRangeOf } from "@/services/fairquote/testing/sample-showrooms";

const thar = { id: "thar-lx-4wd-at", name: "Mahindra Thar LX 4WD AT" };
const states = [
  { code: "TG", name: "Telangana", carsPriced: 13 },
  { code: "OD", name: "Odisha", carsPriced: 0 },
];
const coverage = {
  places: { total: 4, examples: [{ pincode: "500084", locality: "Kondapur" }] },
  cars: [{ variantId: thar.id, name: thar.name, quotes: 3 }],
};
const deccan: Showroom = {
  id: "deccan-auto",
  name: "Deccan Auto",
  area: "Gachibowli",
  distanceKm: 19,
  price: 18_50_000,
  valuePrice: 18_50_000,
  complete: true,
  badges: ["lowest_price"],
  confidence: "verified",
  verifiedDaysAgo: 1,
  highlights: [],
  history: [],
  offerId: 7,
};
const board = (showrooms: Showroom[]) => ({
  variant: thar,
  radiusKm: 20,
  total: showrooms.length,
  priceRange: priceRangeOf(showrooms),
  showrooms,
  sourceNote: "",
});
// As the API writes it (backend notification.pg-repository.ts).
const LINK = "?car=thar-lx-4wd-at&pincode=500201&buyer=company&payment=loan&radius=20&offer=7";
const open = (searchParams: string, onUrlUpdate = vi.fn()) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NuqsTestingAdapter searchParams={searchParams} hasMemory onUrlUpdate={onUrlUpdate}>
        <ComparePage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );

beforeEach(() => vi.resetAllMocks());

describe("a link from an alert", () => {
  it("asks for the purchase and distance the alert was about, and marks its quote", async () => {
    api.compare.mockResolvedValue(board([deccan]));
    open(LINK);
    expect(await screen.findByText("From your alert")).toBeInTheDocument();
    expect(screen.getByText(/from Deccan Auto, is marked below/)).toBeInTheDocument();
    expect(api.compare).toHaveBeenLastCalledWith({
      variantId: "thar-lx-4wd-at",
      pincode: "500201",
      ownerType: "company",
      payment: "loan",
      radiusKm: 20,
    });
    expect(api.status).not.toHaveBeenCalled();
  });

  it.each([
    ["expired", /from Deccan Auto, has expired/],
    ["withdrawn", /from Deccan Auto, was withdrawn/],
    ["available", /can still be had, but it isn’t in this list/],
  ] as const)("explains a quote that is %s and not listed", async (status, message) => {
    api.compare.mockResolvedValue(board([{ ...deccan, offerId: 9 }]));
    const answer: OfferStatus = {
      offerId: 7,
      variantId: thar.id,
      showroomName: "Deccan Auto",
      status,
    };
    api.status.mockResolvedValue(answer);
    open(LINK);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByText("From your alert")).not.toBeInTheDocument();
  });

  it("says so when the quote is unknown", async () => {
    api.compare.mockResolvedValue(board([]));
    api.status.mockResolvedValue(null);
    open(LINK);
    expect(await screen.findByText(/can’t find the quote in this link/)).toBeInTheDocument();
  });

  it("forgets the alert once the buyer asks about something else", async () => {
    api.compare.mockResolvedValue(board([deccan]));
    const onUrlUpdate = vi.fn();
    open(LINK, onUrlUpdate);
    await screen.findByText("From your alert");
    fireEvent.click(screen.getByRole("radio", { name: "First car" }));
    await waitFor(() => expect(screen.queryByText("From your alert")).not.toBeInTheDocument());
    expect(onUrlUpdate.mock.lastCall?.[0]).toMatchObject({
      queryString: expect.not.stringContaining("offer="),
    });
  });
});

describe("nothing to compare", () => {
  it("no quotes near: says so, and where there are some", async () => {
    api.compare.mockResolvedValue(board([]));
    open("?pincode=500201");
    expect(await screen.findByText("No checked quotes near you yet")).toBeInTheDocument();
    expect(await screen.findByText(/Showroom quotes today/)).toHaveTextContent("LX 4WD AT (3)");
  });

  it("a place we don't cover: coverage, no amount and nothing to retry", async () => {
    api.compare.mockRejectedValue(
      new FairQuoteApiError("We don't cover pincode 110001 yet.", 404, "pincode_not_served"),
    );
    open("?pincode=110001");
    expect(await screen.findByText("We don’t cover this yet")).toBeInTheDocument();
    expect(await screen.findByText(/Checked prices so far/)).toHaveTextContent(
      "Checked prices so far: Telangana (13 cars).",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/₹/);
  });

  it("an outage: retry, no sample prices, and the board once it is back", async () => {
    api.compare.mockRejectedValueOnce(
      new FairQuoteApiError("Something went wrong.", 503, undefined),
    );
    api.compare.mockResolvedValue(board([deccan]));
    open("?pincode=500084");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Deccan Auto" })).toBeInTheDocument();
  });
});
