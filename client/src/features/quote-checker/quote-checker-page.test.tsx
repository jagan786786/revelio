import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { QuoteCheckProvider } from "@/providers/quote-check-provider";
import { QuoteCheckerPage } from "./quote-checker-page";

const renderPage = () =>
  render(
    <QuoteCheckProvider>
      <QuoteCheckerPage />
    </QuoteCheckProvider>,
  );

describe("QuoteCheckerPage", () => {
  it("starts on amount entry with no file upload", () => {
    renderPage();
    expect(screen.getByText("Which car is on the quote?")).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it("compares the amounts the buyer typed in", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/Handling \/ logistics/), {
      target: { value: "12000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "See the full audit" }));

    expect(screen.getByText("To question on this quote")).toBeInTheDocument();
    expect(screen.getByText("+₹12,000")).toBeInTheDocument();
  });

  it("flags a line above fair while the buyer types", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/Handling \/ logistics/), {
      target: { value: "12000" },
    });

    expect(screen.getByText("₹12,000 above fair")).toBeInTheDocument();
    expect(screen.getByText("Above fair")).toBeInTheDocument();
  });

  it("returns to entry with the typed amounts kept", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText(/Handling \/ logistics/), {
      target: { value: "12000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "See the full audit" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit amounts" }));

    expect(screen.getByLabelText(/Handling \/ logistics/)).toHaveValue(12000);
  });
});
