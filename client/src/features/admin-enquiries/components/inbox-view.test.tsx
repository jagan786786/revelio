import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { AdminEnquiry } from "@/services/fairquote";
import { InboxView } from "./inbox-view";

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
  phone: "+919849012345",
  consentedAt: "2026-12-22T10:00:00Z",
  statusChangedAt: null,
};

function renderInbox(enquiries: AdminEnquiry[], paging = { hasMore: false }) {
  const state = {
    live: true,
    filter: "new" as const,
    setFilter: vi.fn(),
    enquiries,
    loading: false,
    failed: false,
    ...paging,
    loadingMore: false,
    loadMoreFailed: false,
    loadMore: vi.fn(),
    moving: null,
    markSent: vi.fn(),
    close: vi.fn(),
  };
  render(<InboxView state={state} />);
  return state;
}

describe("InboxView", () => {
  it("shows the buyer's consented contact and moves the enquiry on", () => {
    const state = renderInbox([base]);
    expect(screen.getByRole("link", { name: /\+919849012345/ })).toHaveAttribute(
      "href",
      "tel:+919849012345",
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark passed to showroom" }));
    expect(state.markSent).toHaveBeenCalledWith(base.id);
    fireEvent.click(screen.getByRole("tab", { name: "Closed" }));
    expect(state.setFilter).toHaveBeenCalledWith("closed");
  });

  it("offers older enquiries only while there are more", () => {
    const state = renderInbox([base], { hasMore: true });
    fireEvent.click(screen.getByRole("button", { name: "Load older enquiries" }));
    expect(state.loadMore).toHaveBeenCalledOnce();
    cleanup();
    renderInbox([base]);
    expect(screen.queryByRole("button", { name: "Load older enquiries" })).toBeNull();
  });

  it("won't pass on an enquiry with no consent on record", () => {
    renderInbox([{ ...base, consentedAt: null }]);
    expect(screen.getByRole("button", { name: "Mark passed to showroom" })).toBeDisabled();
    expect(screen.getByText(/no consent on record/)).toBeInTheDocument();
  });
});
