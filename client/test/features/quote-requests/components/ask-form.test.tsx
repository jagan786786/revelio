import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AskFormView } from "@/features/quote-requests/components/ask-form";
import type { AskFormState } from "@/features/quote-requests/hooks/use-ask-form";
import type { EligibleBranch } from "@/services/fairquote";

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({}), useUser: () => ({}), getToken: vi.fn() }));

const branch = (id: string): EligibleBranch => ({
  ...{ branchId: id, showroomId: id, showroomName: `Showroom ${id}`, area: "Kondapur" },
  ...{ distanceKm: 3.2, availability: { kind: "waiting", days: 14, confirmedAt: "" } },
});
function show(change: Partial<AskFormState>) {
  const state: AskFormState = {
    purchase: {
      ...{ variantId: "thar", pincode: "500084", ownerType: "individual", payment: "cash" },
    },
    ...{ setPurchase: vi.fn(), hasExchange: false, setHasExchange: vi.fn() },
    ...{ hours: "48", setHours: vi.fn(), branchIds: [] },
    showrooms: { found: [], loading: false, error: null },
    ...{ pick: vi.fn(), sending: false, send: vi.fn() },
    ...change,
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AskFormView state={state} />
    </QueryClientProvider>,
  );
  return state;
}

describe("asking for a price", () => {
  it("can't be sent to nobody, and says when there is nobody to ask", () => {
    show({});
    expect(screen.getByText(/No showroom near this pincode/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask 0 showrooms" })).toBeDisabled();
  });

  it("stops at five", () => {
    const ids = ["1", "2", "3", "4", "5", "6"];
    const state = show({
      showrooms: { found: ids.map(branch), loading: false, error: null },
      branchIds: ids.slice(0, 5),
    });
    expect(screen.getByRole("checkbox", { name: /Showroom 6/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Showroom 5.*14 days/ }));
    expect(state.pick).toHaveBeenCalledWith("5", false);
    fireEvent.click(screen.getByRole("button", { name: "Ask 5 showrooms" }));
    expect(state.send).toHaveBeenCalledOnce();
  });
});
