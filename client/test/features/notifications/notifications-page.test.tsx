import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NotificationsPage } from "@/features/notifications/notifications-page";

const state = vi.hoisted(() => ({ marked: [] as (string[] | undefined)[] }));
vi.mock("@/features/notifications/hooks/use-notifications", () => ({
  useNotifications: () => ({
    live: true,
    unread: 1,
    loading: false,
    failed: false,
    retry: vi.fn(),
    markRead: (ids?: string[]) => state.marked.push(ids),
    notifications: [
      {
        id: "n1",
        kind: "new_quote",
        title: "New quote for the Mahindra Thar",
        body: "Deccan Auto has a new quote.",
        link: "/compare?car=thar-lx-4wd-at",
        readAt: null,
        createdAt: "2026-12-22T10:00:00Z",
      },
      {
        id: "n2",
        kind: "enquiry_update",
        title: "Odd link",
        body: "Should not be clickable.",
        link: "//evil.example",
        readAt: "2026-12-22T10:00:00Z",
        createdAt: "2026-12-21T10:00:00Z",
      },
    ],
  }),
}));

describe("NotificationsPage", () => {
  it("shows notifications, opens only in-app links, and marks read", () => {
    render(<NotificationsPage />);
    expect(screen.getByText("New quote for the Mahindra Thar")).toBeInTheDocument();
    const open = screen.getAllByRole("link", { name: "Open" });
    expect(open).toHaveLength(1);
    expect(open[0]).toHaveAttribute("href", "/compare?car=thar-lx-4wd-at");

    fireEvent.click(open[0]!);
    fireEvent.click(screen.getByRole("button", { name: /mark all read/i }));
    expect(state.marked).toEqual([["n1"], undefined]);
  });
});
