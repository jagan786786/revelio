"use client";

import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools, type AdminEnquiry } from "@/services/fairquote";

/**
 * Opens WhatsApp with the whole enquiry written to the showroom. The API writes it, to the number
 * the showroom has now, and refuses if that isn't confirmed any more: this page can be hours old.
 * Whether it was really sent only the person knows: they mark the enquiry themselves.
 */
export function SendOnWhatsApp({ enquiry }: { enquiry: AdminEnquiry }) {
  const open = useAdminMutation(
    // The tab is opened by the click itself: browsers block one that opens after an answer.
    async (tab: Window | null) => {
      // Before asking: it is logged.
      if (!tab) throw new Error("Your browser blocked the new tab. Allow it and try again.");
      const link = await adminTools().writeEnquiryOnWhatsApp(enquiry.id);
      tab.opener = null;
      tab.location.replace(link);
    },
    {
      success: () => "Send the message in WhatsApp, then mark the enquiry as passed on.",
      // Refused: the inbox shows something that has changed.
      changes: [adminKeys.enquiries],
      onError: (_, tab) => tab?.close(),
    },
  );
  if (!enquiry.showroomContact.whatsapp) return null;
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={open.isPending || !enquiry.consentedAt}
      onClick={() => open.mutate(window.open("", "_blank"))}
    >
      <MessageCircle aria-hidden /> Send on WhatsApp
    </Button>
  );
}
