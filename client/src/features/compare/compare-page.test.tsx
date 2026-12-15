import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { getShowroomComparison } from "@/services/fairquote";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

import { CompareView } from "./components/compare-view";
import { ComparePage, staticState } from "./compare-page";

describe("ComparePage", () => {
  it("renders the server-fetched list on the first render, with no loading state", async () => {
    const initialData = await getShowroomComparison();
    render(<CompareView state={staticState(initialData)} />);

    expect(
      screen.getByText(`${initialData.showrooms.length} showrooms near you`),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: initialData.showrooms[0]!.name }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("sums up the board in tiles: lowest price, spread and verified quotes", async () => {
    const initialData = await getShowroomComparison();
    render(<CompareView state={staticState(initialData)} />);
    const verified = initialData.showrooms.filter((s) => s.confidence === "verified").length;

    expect(screen.getByText("Lowest price")).toBeInTheDocument();
    expect(screen.getByText("Price spread")).toBeInTheDocument();
    expect(
      screen.getByText(`${String(verified)} of ${String(initialData.showrooms.length)}`),
    ).toBeInTheDocument();
  });

  it("uses the singular for a single showroom", async () => {
    const data = await getShowroomComparison();
    render(<CompareView state={staticState({ ...data, showrooms: data.showrooms.slice(0, 1) })} />);
    expect(screen.getByText("1 showroom near you")).toBeInTheDocument();
  });

  it("reads the filters from the URL and fetches that board (connected page)", async () => {
    const initialData = await getShowroomComparison();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NuqsTestingAdapter searchParams="?radius=5">
          <ComparePage initialData={initialData} />
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/Within 5 km of/)).toBeInTheDocument();
  });
});
