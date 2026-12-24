import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PublishOfferForm } from "@/features/admin-offers/components/publish-offer-form";

const published = vi.hoisted(() => ({ calls: 0 }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<typeof import("@/services/fairquote")>()),
  isLiveApi: () => true,
  listAdminShowrooms: () => Promise.resolve([]),
  listVariants: () => Promise.resolve([]),
  publishShowroomOffer: () => {
    published.calls += 1;
    return Promise.resolve({ id: 1, supersededId: null });
  },
}));

function renderForm() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PublishOfferForm />
    </QueryClientProvider>,
  );
}

describe("PublishOfferForm", () => {
  it("starts with the four charges the API requires", () => {
    renderForm();
    expect(screen.getAllByLabelText("Amount (₹)")).toHaveLength(4);
  });

  it("adds and removes benefit rows", () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: /add benefit/i }));
    expect(screen.getByLabelText("Worth (₹)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));
    expect(screen.queryByLabelText("Worth (₹)")).not.toBeInTheDocument();
  });

  it("explains what's missing instead of sending an incomplete quote", async () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "Record quote" }));
    // The select's placeholder, and now the error under it.
    await waitFor(() => expect(screen.getAllByText("Choose a showroom")).toHaveLength(2));
    await waitFor(() => expect(screen.getAllByText("Whole rupees, digits only")).toHaveLength(4));
    expect(published.calls).toBe(0);
  });
});
