import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { getSampleQuote } from "@/services/fairquote/testing/sample-pricing";
import { AuditedLinesTable } from "@/components/shared/audited-lines-table";

describe("AuditedLinesTable", () => {
  it("shows the overcharge for flagged lines and explains a line on demand", () => {
    render(<AuditedLinesTable lines={getSampleQuote().lines} />);

    expect(screen.getByText("+₹8,000")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Explain Handling / logistics" }));
    expect(screen.getByText(/not a required government fee/i)).toBeInTheDocument();
  });
});
