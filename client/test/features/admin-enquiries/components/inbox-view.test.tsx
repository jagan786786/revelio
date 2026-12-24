import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { AdminEnquiry } from "@/services/fairquote";

const viewContact = vi.hoisted(() => vi.fn());
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  adminTools: () => ({ viewContact }),
}));

import { InboxView } from "@/features/admin-enquiries/components/inbox-view";

const base: AdminEnquiry = {
  id: "ab12cd34-0000-4000-8000-000000000000",
  showroomId: "deccan-auto",
  showroomName: "Deccan Auto",
  variantId: "thar-lx-4wd-at",
  variantName: "Mahindra Thar LX",
  preferredContact: "call",
  message: "Delivery this month?",
  status: "new",
  createdAt: "2026-12-22T10:00:00Z",
  buyerName: "Sai Krishna",
  phone: "+91••••••2345",
  consentedAt: "2026-12-22T10:00:00Z",
  statusChangedAt: null,
  closeReason: null,
  showroomContact: { phone: "+914023456702", whatsapp: "+919849012302", email: null },
};

function renderInbox(enquiries: AdminEnquiry[], paging = { hasMore: false }) {
  const state = {
    filter: "new" as const,
    setFilter: vi.fn(),
    enquiries,
    loading: false,
    failed: false,
    more: { ...paging, loading: false, failed: false, onLoad: vi.fn() },
    search: "",
    setSearch: vi.fn(),
    reopen: vi.fn(),
    moving: null,
    markSent: vi.fn(),
    close: vi.fn(),
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InboxView state={state} />
    </QueryClientProvider>,
  );
  return state;
}

describe("InboxView", () => {
  it("shows the buyer's number only when asked, and moves the enquiry on", async () => {
    viewContact.mockResolvedValue({ phone: "+919849012345" });
    const state = renderInbox([base]);
    expect(screen.queryByRole("link", { name: /\+919849012345/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show number" }));
    expect(await screen.findByRole("link", { name: /\+919849012345/ })).toHaveAttribute(
      "href",
      "tel:+919849012345",
    );
    expect(viewContact).toHaveBeenCalledWith(base.id);
    fireEvent.click(screen.getByRole("button", { name: "Mark passed to showroom" }));
    expect(state.markSent).toHaveBeenCalledWith(base.id);
    fireEvent.click(screen.getByRole("tab", { name: "Closed" }));
    expect(state.setFilter).toHaveBeenCalledWith("closed");
  });

  it("offers older enquiries only while there are more", () => {
    const state = renderInbox([base], { hasMore: true });
    fireEvent.click(screen.getByRole("button", { name: "Load older enquiries" }));
    expect(state.more.onLoad).toHaveBeenCalledOnce();
    cleanup();
    renderInbox([base]);
    expect(screen.queryByRole("button", { name: "Load older enquiries" })).toBeNull();
  });

  it("asks why before closing, and offers to reopen a closed one", () => {
    const state = renderInbox([base]);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "Close enquiry" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Why close it" }), { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("option", { name: "No answer" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Close enquiry" }));
    expect(state.close).toHaveBeenCalledWith(base.id, "no_answer");
    cleanup();

    const closed = renderInbox([{ ...base, status: "closed", closeReason: "no_answer" }]);
    expect(screen.getByText(/No answer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect(closed.reopen).toHaveBeenCalledWith(base.id);
  });

  it("shows how to reach the showroom without leaving the inbox", () => {
    renderInbox([base]);
    expect(screen.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
      "href",
      "https://wa.me/919849012302",
    );
  });

  it("won't pass on an enquiry with no consent on record", () => {
    renderInbox([{ ...base, consentedAt: null }]);
    expect(screen.getByRole("button", { name: "Mark passed to showroom" })).toBeDisabled();
    expect(screen.getByText(/no consent on record/)).toBeInTheDocument();
  });
});
