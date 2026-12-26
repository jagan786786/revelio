import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CarVariant, NewEnquiry, Showroom } from "@/services/fairquote";
import { ContactShowroom } from "@/features/enquiries/components/contact-showroom";

const sent = vi.hoisted(() => ({
  calls: [] as { enquiry: NewEnquiry; key: string }[],
  fail: false,
  /** Set: the answer waits for this. */
  until: null as Promise<void> | null,
}));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/account", () => ({
  useAccount: () => ({ account: { fullName: "Sai Krishna" } }),
  RequirePermission: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<typeof import("@/services/fairquote")>()),
  sendEnquiry: async (enquiry: NewEnquiry, key: string) => {
    sent.calls.push({ enquiry, key });
    if (sent.until) await sent.until;
    if (sent.fail) throw new Error("We couldn’t reach FairQuote.");
    return {
      enquiryId: "ab12cd34-0000",
      reference: "AB12CD34",
      showroomName: "Metro Motors",
      links: { call: "tel:+914012345678", whatsapp: null, email: null },
    };
  },
}));

const showroom: Showroom = {
  id: "metro-motors",
  name: "Metro Motors",
  area: "Kondapur",
  distanceKm: 3,
  price: 18_36_600,
  valuePrice: 18_23_400,
  complete: true,
  badges: [],
  confidence: "verified",
  highlights: [],
  history: [],
  offerId: 42,
  contact: { phone: "+914012345678", whatsapp: null, email: null },
};
const variant = { id: "thar-lx-4wd-at", name: "Mahindra Thar LX" } as CarVariant;

async function renderForm() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ContactShowroom showroom={showroom} variant={variant} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /contact this showroom/i }));
  await screen.findByLabelText("Mobile number"); // the form is loaded when it is opened
}

const send = () => fireEvent.click(screen.getByRole("button", { name: "Send to Metro Motors" }));

describe("ContactShowroom", () => {
  beforeEach(() => {
    sent.calls = [];
    sent.fail = false;
    sent.until = null;
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("sends the enquiry for this showroom's quote and shows how to reach them", async () => {
    await renderForm();
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "98490 12345" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /share my name/i }));
    send();

    expect(await screen.findByText(/Your reference is AB12CD34/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /call/i })).toHaveAttribute(
      "href",
      "tel:+914012345678",
    );
    expect(sent.calls[0]?.enquiry).toMatchObject({
      showroomId: "metro-motors",
      variantId: "thar-lx-4wd-at",
      offerId: 42,
      buyerName: "Sai Krishna",
      phone: "9849012345",
    });
  });

  it("retries with the same Idempotency-Key, so a retry can't create a second enquiry", async () => {
    sent.fail = true;
    await renderForm();
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "9849012345" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /share my name/i }));
    send();
    await waitFor(() => expect(sent.calls).toHaveLength(1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send to Metro Motors" })).toBeEnabled(),
    );
    send();
    await waitFor(() => expect(sent.calls).toHaveLength(2));
    expect(sent.calls[1]?.key).toBe(sent.calls[0]?.key);
    expect(sent.calls[0]?.key).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it("keeps the Idempotency-Key when the form is closed and opened again", async () => {
    sent.fail = true;
    await renderForm();
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "9849012345" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /share my name/i }));
    send();
    await waitFor(() => expect(sent.calls).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: /contact this showroom/i }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send to Metro Motors" })).toBeEnabled(),
    );
    send();
    await waitFor(() => expect(sent.calls).toHaveLength(2));
    expect(sent.calls[1]?.key).toBe(sent.calls[0]?.key);
  });

  it("closed and opened while it is still sending: can't be sent again, and shows the receipt", async () => {
    let answer = () => {};
    sent.until = new Promise((resolve) => (answer = resolve));
    await renderForm();
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "9849012345" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /share my name/i }));
    send();
    await waitFor(() => expect(sent.calls).toHaveLength(1));

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: /contact this showroom/i }));
    expect(screen.getByRole("button", { name: /sending/i })).toBeDisabled();

    answer();
    expect(await screen.findByText(/Your reference is AB12CD34/)).toBeInTheDocument();
    expect(sent.calls).toHaveLength(1);
  });

  it("won't send without consent to share the number", async () => {
    await renderForm();
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "9849012345" } });
    send();
    expect(await screen.findByText("Tick this to send your enquiry")).toBeInTheDocument();
    expect(sent.calls).toHaveLength(0);
  });

  it("checks the number before sending, and never writes contact details to browser storage", async () => {
    await renderForm();
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "12345" } });
    send();
    expect(await screen.findByText("A 10-digit Indian mobile number")).toBeInTheDocument();
    expect(sent.calls).toHaveLength(0);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });
});
