import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import type { AdminOverview } from "@/services/fairquote";

const getOverview = vi.hoisted(() => vi.fn());
const granted = vi.hoisted(() => ({ permissions: ["overview:read", "offers:publish"] }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  overviewQuery: () => ({ queryKey: ["overview"], queryFn: getOverview }),
}));
vi.mock("@/features/account", () => ({
  usePermissions: () => ({ can: (name: string) => granted.permissions.includes(name) }),
}));

import { OverviewScreen } from "@/features/admin-home/components/overview-screen";

const nothing = { total: 0, items: [] };
const overview: AdminOverview = {
  newEnquiries: { total: 3, oldestAt: null },
  oldQuotes: nothing,
  hiddenQuotes: {
    total: 7,
    items: [
      {
        id: 1,
        showroomId: "metro-motors",
        showroomName: "Metro Motors",
        variantName: "Thar",
        collectedOn: "2026-10-01",
      },
    ],
  },
  showroomsWithoutQuote: nothing,
  carsWithoutPrice: nothing,
  quotesToReview: {
    total: 1,
    items: [
      {
        id: 5,
        showroomId: "deccan-auto",
        showroomName: "Deccan Auto",
        variantName: "Creta",
        collectedOn: "2026-12-20",
      },
    ],
  },
  unreviewedRules: nothing,
  casesWithoutRule: nothing,
  oldestPendingAt: null,
  undelivered: 2,
  quoteAge: { oldAfterDays: 15, hiddenAfterDays: 45 },
};

const show = () => {
  getOverview.mockResolvedValue(overview);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OverviewScreen />
    </QueryClientProvider>,
  );
};

describe("OverviewScreen", () => {
  it("leads to the showroom whose quote is hidden, and says how many more there are", async () => {
    show();
    expect(await screen.findByRole("link", { name: /Metro Motors/ })).toHaveAttribute(
      "href",
      "/admin/offers?showroom=metro-motors",
    );
    expect(screen.getByText("And 6 more")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("2 notifications");
  });

  it("leads a reviewer to the quotes buyers can't see yet; others have nothing to do there", async () => {
    granted.permissions = ["overview:read", "offers:publish", "offers:review"];
    show();
    expect(await screen.findByRole("link", { name: /Deccan Auto/ })).toHaveAttribute(
      "href",
      "/admin/offers?showroom=deccan-auto&review=true",
    );
    cleanup();
    granted.permissions = ["overview:read", "offers:publish"];
    show();
    expect(await screen.findByText("Collect new quotes")).toBeInTheDocument();
    expect(screen.queryByText("Quotes to review")).toBeNull();
  });

  it("shows support staff the numbers, not quotes they can't change", async () => {
    granted.permissions = ["overview:read", "enquiries:manage"];
    show();
    expect(await screen.findByText("New enquiries")).toBeInTheDocument();
    expect(screen.queryByText("Collect new quotes")).toBeNull();
  });
});
