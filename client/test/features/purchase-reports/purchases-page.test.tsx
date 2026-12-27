import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { PurchasesPage } from "@/features/purchase-reports/purchases-page";
import type { StartingPoint } from "@/features/purchase-reports/lib/from-quote";

const api = vi.hoisted(() => ({ reportPurchase: vi.fn(), open: vi.fn() }));
const start: StartingPoint = {
  quote: { type: "private_offer", requestId: "r1" },
  variantId: "thar",
  variantName: "Thar",
  showroomName: "Deccan Auto",
  charges: [{ code: "ex_showroom", amount: 10_00_000 }],
  discounts: {},
};
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/account", () => ({
  RequirePermission: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/features/purchase-reports/components/my-purchases", () => ({
  MyPurchases: () => <button onClick={() => api.open()}>Open it again</button>,
}));
vi.mock("@/features/purchase-reports/hooks/use-starting-point", () => ({
  useStartingPoint: () => {
    const [open, setOpen] = useState(true);
    api.open.mockImplementation(() => setOpen(true));
    return {
      starting: open ? { status: "ready", start } : { status: "none" },
      close: () => setOpen(false),
    };
  },
}));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<typeof import("@/services/fairquote")>()),
  isLiveApi: () => true,
  purchaseReports: () => api,
}));

const fillAndSend = async () => {
  fireEvent.change(await screen.findByLabelText("Date on the invoice"), {
    target: { value: "2026-12-01" },
  });
  fireEvent.change(screen.getByLabelText("Which paper shows this?"), {
    target: { value: "INV-1" },
  });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Share what I paid" }));
};

it("sent, closed and sent again: the same key; and a late answer doesn't close the form", async () => {
  let answer = (_report: object) => {};
  api.reportPurchase.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  api.reportPurchase.mockReturnValue(new Promise(() => undefined));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PurchasesPage />
    </QueryClientProvider>,
  );
  await fillAndSend();
  await waitFor(() => expect(api.reportPurchase).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Open it again" }));
  await fillAndSend();
  await waitFor(() => expect(api.reportPurchase).toHaveBeenCalledTimes(2));
  const [first, second] = api.reportPurchase.mock.calls.map(([, key]) => key as string);
  expect(second).toBe(first);
  answer({});
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.getByLabelText("Date on the invoice")).toBeInTheDocument();
});
