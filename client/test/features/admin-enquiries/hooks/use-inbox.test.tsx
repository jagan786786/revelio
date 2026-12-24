import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listInbox = vi.hoisted(() => vi.fn());
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  isLiveApi: () => true,
  adminInboxQuery: (query: object) => ({
    queryKey: ["fairquote", "admin", "enquiries", query],
    queryFn: ({ pageParam }: { pageParam: string | null }) => listInbox(query, pageParam),
    initialPageParam: null,
    getNextPageParam: (page: { nextAfter: string | null }) => page.nextAfter,
  }),
}));

import { useInbox } from "@/features/admin-enquiries/hooks/use-inbox";

const wrapperAt = (searchParams: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NuqsTestingAdapter searchParams={searchParams}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          {children}
        </QueryClientProvider>
      </NuqsTestingAdapter>
    );
  };
const wrapper = wrapperAt("");

describe("useInbox", () => {
  beforeEach(() => listInbox.mockReset());

  it("adds older enquiries below the ones shown, until there are none", async () => {
    listInbox
      .mockResolvedValueOnce({ items: [{ id: "b" }], nextAfter: "b" })
      .mockResolvedValueOnce({ items: [{ id: "a" }], nextAfter: null });
    const { result } = renderHook(useInbox, { wrapper });
    await waitFor(() => expect(result.current.more.hasMore).toBe(true));

    act(() => result.current.more.onLoad());
    await waitFor(() => expect(result.current.enquiries.map((e) => e.id)).toEqual(["b", "a"]));
    expect(listInbox).toHaveBeenLastCalledWith(
      { status: "new", search: null, showroomId: null },
      "b",
    );
    expect(result.current.more.hasMore).toBe(false);
  });

  it("searches every status, whatever tab was open", async () => {
    listInbox.mockResolvedValue({ items: [], nextAfter: null });
    renderHook(useInbox, { wrapper: wrapperAt("?status=closed&q=AB12CD34") });
    await waitFor(() =>
      expect(listInbox).toHaveBeenCalledWith(
        { status: null, search: "AB12CD34", showroomId: null },
        null,
      ),
    );
  });

  it("keeps what is on screen when loading more fails", async () => {
    listInbox
      .mockResolvedValueOnce({ items: [{ id: "b" }], nextAfter: "b" })
      .mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(useInbox, { wrapper });
    await waitFor(() => expect(result.current.more.hasMore).toBe(true));

    act(() => result.current.more.onLoad());
    await waitFor(() => expect(result.current.more.failed).toBe(true));
    expect(result.current.failed).toBe(false);
    expect(result.current.enquiries).toHaveLength(1);
  });
});
