import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listInbox = vi.hoisted(() => vi.fn());
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  isLiveApi: () => true,
  adminInboxQuery: (status: string | null) => ({
    queryKey: ["fairquote", "admin", "enquiries", status],
    queryFn: ({ pageParam }: { pageParam: string | null }) => listInbox(status, pageParam),
    initialPageParam: null,
    getNextPageParam: (page: { nextAfter: string | null }) => page.nextAfter,
  }),
}));

import { useInbox } from "./use-inbox";

const wrapper = ({ children }: { children: ReactNode }) => (
  <NuqsTestingAdapter>
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {children}
    </QueryClientProvider>
  </NuqsTestingAdapter>
);

describe("useInbox", () => {
  beforeEach(() => listInbox.mockReset());

  it("adds older enquiries below the ones shown, until there are none", async () => {
    listInbox
      .mockResolvedValueOnce({ enquiries: [{ id: "b" }], nextAfter: "b" })
      .mockResolvedValueOnce({ enquiries: [{ id: "a" }], nextAfter: null });
    const { result } = renderHook(useInbox, { wrapper });
    await waitFor(() => expect(result.current.hasMore).toBe(true));

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.enquiries.map((e) => e.id)).toEqual(["b", "a"]));
    expect(listInbox).toHaveBeenLastCalledWith("new", "b");
    expect(result.current.hasMore).toBe(false);
  });

  it("keeps what is on screen when loading more fails", async () => {
    listInbox
      .mockResolvedValueOnce({ enquiries: [{ id: "b" }], nextAfter: "b" })
      .mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(useInbox, { wrapper });
    await waitFor(() => expect(result.current.hasMore).toBe(true));

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.loadMoreFailed).toBe(true));
    expect(result.current.failed).toBe(false);
    expect(result.current.enquiries).toHaveLength(1);
  });
});
