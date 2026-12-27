import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportPrice } from "@/features/price-reports/components/report-price";
import { defaultFairPriceInput } from "@/services/fairquote";

const api = vi.hoisted(() => ({ reportPrice: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/account", () => ({
  RequirePermission: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<typeof import("@/services/fairquote")>()),
  isLiveApi: () => true,
  priceReports: () => api,
}));

const openForm = () => fireEvent.click(screen.getByRole("button", { name: /amounts wrong/i }));
const submit = () => fireEvent.submit(screen.getByRole("form", { name: "Report a wrong amount" }));
const keys = () => api.reportPrice.mock.calls.map(([, key]) => key as string);

describe("reporting a price, with the form closed and opened again", () => {
  beforeEach(async () => {
    api.reportPrice.mockReset();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReportPrice
          subject={{
            purchase: defaultFairPriceInput,
            on: { type: "fair_price" },
            amounts: [{ code: "road-tax", label: "Road tax", amount: 2_74_500 }],
          }}
        />
      </QueryClientProvider>,
    );
    openForm();
    await screen.findByRole("form", { name: "Report a wrong amount" });
  });

  it("while it is sending: can't be sent again, and shows the reference", async () => {
    let answer = (_receipt: object) => {};
    api.reportPrice.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    submit();
    await waitFor(() => expect(keys()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    openForm();
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    answer({ reference: "R-1234" });
    expect(await screen.findByText("R-1234")).toBeInTheDocument();
    expect(keys()).toHaveLength(1);
  });

  it("after a lost answer: goes with the same key, so the API stores one", async () => {
    api.reportPrice.mockRejectedValueOnce(new Error("We couldn’t reach FairQuote."));
    submit();
    await waitFor(() => expect(keys()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    openForm();
    await waitFor(() => expect(screen.getByRole("button", { name: "Send report" })).toBeEnabled());
    api.reportPrice.mockResolvedValue({ reference: "R-1234" });
    submit();
    expect(await screen.findByText("R-1234")).toBeInTheDocument();
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).toBe(keys()[0]);
  });
});
