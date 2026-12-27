import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QuoteRecord } from "@/services/fairquote";

const api = vi.hoisted(() => ({
  listQuotes: vi.fn(),
  listQuoteReviews: vi.fn(),
  reviewQuote: vi.fn(),
}));
const granted = vi.hoisted(() => ({ permissions: ["offers:publish", "offers:review"] }));
vi.mock("@/services/fairquote/session", () => ({ liveApi: api }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  isLiveApi: () => true,
  adminShowroomsQuery: () => ({ queryKey: ["showrooms"], queryFn: () => [] }),
}));
vi.mock("@/features/account", () => ({
  usePermissions: () => ({ can: (name: string) => granted.permissions.includes(name) }),
}));

import { QuoteHistory } from "@/features/admin-offers/components/quote-history";

const quote: QuoteRecord = {
  id: 7,
  version: 3,
  review: null,
  visibility: "waiting_for_review",
  shownUntil: "2027-02-06",
  state: "current",
  age: "fresh",
  showroomId: "metro-motors",
  showroomName: "Metro Motors",
  variantId: "thar-lx-4wd-at",
  ownerType: "company",
  variantName: "Thar",
  validFrom: "2026-12-24",
  validUntil: null,
  createdAt: "2026-12-24T05:00:00Z",
  collectedOn: "2026-12-23",
  source: "dealer_quote",
  waitingDays: null,
  insurance: null,
  notes: null,
  withdrawnReason: null,
  charges: [{ code: "ex_showroom", amountRupees: 15_25_000 }],
  benefits: [],
};
const show = (searchParams = "") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NuqsTestingAdapter searchParams={searchParams} hasMemory>
        <QuoteHistory onCorrect={vi.fn()} />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  granted.permissions = ["offers:publish", "offers:review"];
  api.listQuotes.mockResolvedValue({ items: [quote], nextAfter: null });
  api.listQuoteReviews.mockResolvedValue([
    {
      id: 1,
      offerId: 6,
      reviewedVersion: 1,
      decision: "approved",
      reviewerId: "user_boss",
      reviewedAt: "2026-12-20T05:00:00Z",
      evidenceRef: "drive:proforma-6",
      reason: null,
    },
  ]);
});

describe("QuoteHistory", () => {
  it("shows where a quote stands, and until when buyers would see it", async () => {
    show();
    expect(await screen.findByText("To review")).toBeInTheDocument();
    expect(screen.getByText(/Thar, for a company/)).toBeInTheDocument();
    expect(
      screen.getByText(/Hidden until reviewed, then shown until 6 Feb 2027/),
    ).toBeInTheDocument();
  });

  it("approves the version on screen, with where the evidence is", async () => {
    api.reviewQuote.mockResolvedValue({ id: 7, version: 4 });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Review" }));
    // The decision on the wrong version it corrects is still there to read.
    const earlier = await screen.findByRole("list", { name: "Earlier decisions" });
    expect(within(earlier).getByText(/drive:proforma-6/)).toBeInTheDocument();
    expect(earlier).toHaveTextContent("the version this one corrects");

    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve).toBeDisabled(); // no evidence, no yes
    fireEvent.change(screen.getByLabelText("Where the evidence is kept"), {
      target: { value: "drive:proforma-7" },
    });
    fireEvent.click(approve);
    await waitFor(() =>
      expect(api.reviewQuote).toHaveBeenCalledWith(7, 3, {
        decision: "approved",
        evidenceRef: "drive:proforma-7",
        reason: null,
      }),
    );
  });

  it("needs a reason to reject, and reads the list again when it was too late", async () => {
    api.reviewQuote.mockRejectedValue(new Error("Someone else reviewed this quote"));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Review" }));
    const reject = screen.getByRole("button", { name: "Reject" });
    expect(reject).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: "Wrong car" } });
    fireEvent.click(reject);
    await waitFor(() => expect(api.listQuotes).toHaveBeenCalledTimes(2));
    expect(api.reviewQuote).toHaveBeenCalledWith(7, 3, {
      decision: "rejected",
      evidenceRef: null,
      reason: "Wrong car",
    });
  });

  it("can list only what waits for a review", async () => {
    show("?review=true");
    await screen.findByText("To review");
    expect(api.listQuotes).toHaveBeenCalledWith({ showroomId: null, toReview: true }, null);
  });

  it("offers no review, and asks for no evidence, without the permission", async () => {
    granted.permissions = ["offers:publish"];
    show();
    expect(await screen.findByRole("button", { name: "Correct" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Review" })).not.toBeInTheDocument();
    expect(api.listQuoteReviews).not.toHaveBeenCalled();
  });
});
