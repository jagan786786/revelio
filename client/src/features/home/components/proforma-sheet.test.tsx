import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { formatRupees } from "@/lib/format";
import { getSampleQuote, summarizeQuote } from "@/services/fairquote";
import { ProformaSheet } from "./proforma-sheet";

describe("ProformaSheet", () => {
  it("stamps the computed overcharge and describes the flagged lines for screen readers", () => {
    const summary = summarizeQuote(getSampleQuote().lines);
    render(<ProformaSheet />);

    expect(screen.getAllByText(formatRupees(summary.overcharge)).length).toBeGreaterThan(0);
    const caption = screen.getByText(/marked up by FairQuote/);
    for (const line of summary.flaggedLines) expect(caption).toHaveTextContent(line.label);
  });

  it("adds a pen note to every flagged line", () => {
    render(<ProformaSheet />);
    expect(screen.getByText("didn't ask for these")).toBeInTheDocument();
    expect(screen.getByText("not a govt fee")).toBeInTheDocument();
    expect(screen.getByText(/^same cover/)).toBeInTheDocument();
  });
});
