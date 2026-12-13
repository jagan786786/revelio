import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { getShowroomComparison } from "@/services/fairquote";
import { ComparePage } from "./compare-page";

describe("ComparePage", () => {
  it("renders the server-fetched list on the first render, with no loading state", async () => {
    const initialData = await getShowroomComparison();
    render(<ComparePage initialData={initialData} />);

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
    render(<ComparePage initialData={initialData} />);
    const verified = initialData.showrooms.filter((s) => s.confidence === "verified").length;

    expect(screen.getByText("Lowest price")).toBeInTheDocument();
    expect(screen.getByText("Price spread")).toBeInTheDocument();
    expect(
      screen.getByText(`${String(verified)} of ${String(initialData.showrooms.length)}`),
    ).toBeInTheDocument();
  });

  it("uses the singular for a single showroom", async () => {
    const data = await getShowroomComparison();
    render(<ComparePage initialData={{ ...data, showrooms: data.showrooms.slice(0, 1) }} />);
    expect(screen.getByText("1 showroom near you")).toBeInTheDocument();
  });
});
