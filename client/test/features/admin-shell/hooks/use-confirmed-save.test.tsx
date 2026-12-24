import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { FairQuoteApiError } from "@/services/fairquote";
import { useConfirmedSave } from "@/features/admin-shell/hooks/use-confirmed-save";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

it("says yes only to the warning on screen, and shows a new one if it changed", async () => {
  const warn = (message: string) => new FairQuoteApiError(message, 422, "unusual_amount");
  const save = vi
    .fn()
    .mockRejectedValueOnce(warn("Far from ₹15 lakh."))
    .mockRejectedValueOnce(warn("Far from ₹13 lakh."))
    .mockResolvedValueOnce({ id: 1 });
  const { result } = renderHook(
    () => useConfirmedSave(save, { success: () => "Saved", changes: [] }),
    { wrapper },
  );
  act(() => result.current.submit("price"));
  await waitFor(() => expect(result.current.unusual).toBe("Far from ₹15 lakh."));
  act(() => result.current.saveAnyway());
  await waitFor(() => expect(result.current.unusual).toBe("Far from ₹13 lakh."));
  act(() => result.current.saveAnyway());
  await waitFor(() => expect(result.current.unusual).toBeNull());
  expect(save.mock.calls.map(([, confirmation]) => confirmation)).toEqual([
    { confirmUnusual: false },
    { confirmUnusual: true, reviewedWarning: "Far from ₹15 lakh." },
    { confirmUnusual: true, reviewedWarning: "Far from ₹13 lakh." },
  ]);
});
