import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import { QuoteCheckProvider } from "@/providers/quote-check-provider";
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("next/navigation", () => ({
  usePathname: () => null,
  useRouter: () => ({ push: vi.fn() }),
}));
const buying = { pincode: "500084", ownerType: "individual", payment: "loan" };
vi.mock("@/features/account", () => ({
  useAccount: () => ({ account: { preferences: { buying } } }),
  RequirePermission: () => null,
}));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: () => cars }),
  quoteTemplateQuery: (input: FairPriceInput) => ({
    queryKey: ["template", input],
    queryFn: () => getQuoteForVariant(input.variantId, input),
  }),
  auditQuote: (quote: QuoteCheck) => Promise.resolve(quote),
}));

import { purchaseHref } from "@/lib/purchase-link";
import type { FairPriceInput, QuoteCheck } from "@/services/fairquote";
import { cars, getQuoteForVariant } from "@/services/fairquote/testing/sample-pricing";
import { QuoteCheckerPage } from "@/features/quote-checker/quote-checker-page";

const renderPage = (searchParams = "") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NuqsTestingAdapter searchParams={searchParams}>
        <QuoteCheckProvider>
          <QuoteCheckerPage />
        </QuoteCheckProvider>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );

describe("QuoteCheckerPage", () => {
  it("starts on amount entry with no file upload", () => {
    renderPage();
    expect(screen.getByText("Which car is on the quote?")).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it("compares the amounts the buyer typed in", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText(/Handling \/ logistics/), {
      target: { value: "12000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "See the full audit" }));

    expect(await screen.findByText("To question on this quote")).toBeInTheDocument();
    expect(screen.getByText("+₹12,000")).toBeInTheDocument();
  });

  it("flags a line above fair while the buyer types", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText(/Handling \/ logistics/), {
      target: { value: "12000" },
    });

    expect(screen.getByText("₹12,000 above fair")).toBeInTheDocument();
    expect(screen.getByText("Above fair")).toBeInTheDocument();
  });

  it("returns to entry with the typed amounts kept", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText(/Handling \/ logistics/), {
      target: { value: "12000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "See the full audit" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit amounts" }));

    expect(screen.getByLabelText(/Handling \/ logistics/)).toHaveValue(12000);
  });

  it("audits the purchase the link carries, not the usual car on a loan", async () => {
    const creta = getQuoteForVariant("creta-sx-o").fair;
    const link = purchaseHref("/quote-checker", {
      ...creta,
      pincode: "500032",
      ownerType: "company",
      payment: "cash",
    });
    renderPage(link.slice(link.indexOf("?")));
    await screen.findByLabelText(/Road tax/);
    expect(screen.getByRole("combobox", { name: "Car and variant" })).toHaveTextContent(/Creta/);
    expect(screen.getByRole("radio", { name: "Company" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Cash" })).toBeChecked();
    expect(screen.getByText(/For pincode 500032/)).toBeInTheDocument();
  });

  it("ignores a link it can't read", async () => {
    renderPage("?pincode=12&buyer=alien&payment=gold");
    await screen.findByLabelText(/Road tax/);
    expect(screen.getByRole("combobox", { name: "Car and variant" })).toHaveTextContent(/Thar/);
    expect(screen.getByRole("radio", { name: "First car" })).toBeChecked();
    expect(screen.getByText(/For pincode 500084/)).toBeInTheDocument();
  });

  it("takes an amount on a charge that should be ₹0", async () => {
    renderPage("?payment=cash");
    // No loan, so no hypothecation fee is due. The dealer wrote one anyway.
    const fee = await screen.findByLabelText(/Hypothecation/i);
    expect(fee).toHaveValue(0);
    fireEvent.change(fee, { target: { value: "3000" } });
    fireEvent.click(screen.getByRole("button", { name: "See the full audit" }));
    expect(await screen.findByText("+₹3,000")).toBeInTheDocument();
  });

  it("keeps a cleared box on screen, empty, ready for another number", async () => {
    renderPage();
    const roadTax = await screen.findByLabelText(/Road tax/);
    fireEvent.change(roadTax, { target: { value: "" } });
    expect(screen.getByLabelText(/Road tax/)).toBe(roadTax);
    expect(roadTax).toHaveValue(null);
    fireEvent.change(roadTax, { target: { value: "5" } });
    expect(roadTax).toHaveValue(5);
  });
});
