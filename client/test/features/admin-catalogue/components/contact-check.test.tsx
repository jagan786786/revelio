import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ send: vi.fn(), confirm: vi.fn(), state: vi.fn(), allowed: true }));
vi.mock("@/features/account", () => ({ usePermissions: () => ({ can: () => api.allowed }) }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  sendShowroomEmailCode: api.send,
  confirmShowroomEmail: api.confirm,
  confirmShowroomWhatsApp: api.state,
}));

import { ContactCheck } from "@/features/admin-catalogue/components/contact-check";
import type { AdminShowroom, CheckedChannel } from "@/services/fairquote";

const showroom = (over: Partial<AdminShowroom> = {}) =>
  ({
    id: "deccan-auto",
    name: "Deccan Auto",
    email: "sales@deccan.example",
    emailConfirmed: false,
    ...over,
  }) as AdminShowroom;
const show = (over?: Partial<AdminShowroom>, channel: CheckedChannel = "email") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ContactCheck showroom={showroom(over)} channel={channel} />
    </QueryClientProvider>,
  );
beforeEach(() => {
  api.send.mockReset().mockResolvedValue(undefined);
  api.confirm.mockReset().mockResolvedValue(undefined);
  api.state.mockReset().mockResolvedValue(undefined);
});

describe("a showroom's email address in the list", () => {
  it("is confirmed with the code the showroom reads out", async () => {
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm the email address of Deccan Auto" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    await waitFor(() => expect(api.send).toHaveBeenCalledWith("deccan-auto"));
    const confirm = screen.getByRole("button", { name: "Confirm" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Email code for Deccan Auto"), {
      target: { value: "123 456" },
    });
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(confirm);
    await waitFor(() => expect(api.confirm).toHaveBeenCalledWith("deccan-auto", "123456"));
  });

  it("a WhatsApp number is confirmed by saying how it was checked", async () => {
    show({ whatsapp: "+919849012302", whatsappConfirmed: false }, "whatsapp");
    fireEvent.click(screen.getByRole("button", { name: /^Confirm the WhatsApp number/ }));
    expect(screen.queryByRole("button", { name: "Send code" })).toBeNull();
    const confirm = screen.getByRole("button", { name: "Confirm" });
    const how = screen.getByLabelText("How you checked the WhatsApp number of Deccan Auto");
    fireEvent.change(how, { target: { value: "yes" } });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(how, { target: { value: "Rang the number on the brand's site " } });
    fireEvent.click(confirm);
    // With the number that was on the screen.
    await waitFor(() =>
      expect(api.state).toHaveBeenCalledWith(
        "deccan-auto",
        "+919849012302",
        "Rang the number on the brand's site",
      ),
    );
  });

  it("an editor sees that an admin has to confirm it", () => {
    api.allowed = false;
    const { container } = show();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).toContain("An admin has to confirm it");
    api.allowed = true;
  });

  it("asks for nothing once confirmed, or without an address", () => {
    show({ emailConfirmed: true });
    expect(screen.queryByRole("button")).toBeNull();
    expect(show({ email: null }).container.textContent).toBe("");
  });
});
