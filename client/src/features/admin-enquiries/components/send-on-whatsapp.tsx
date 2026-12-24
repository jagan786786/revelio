"use client";

import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAdminMutation } from "@/features/admin-shell";
import { adminTools, type AdminEnquiry } from "@/services/fairquote";
import { whatsAppToShowroom } from "../lib/showroom-message";

/**
 * Opens WhatsApp with the whole enquiry written to the showroom. The message has the buyer's
 * number in it, so it is asked for like any other look at it, and logged. Whether it was really
 * sent only the person knows: they mark the enquiry themselves.
 */
export function SendOnWhatsApp({ enquiry }: { enquiry: AdminEnquiry }) {
  const open = useAdminMutation(
    // The tab is opened by the click itself: browsers block one that opens after an answer.
    async (tab: Window | null) => {
      // Before asking: a look at the number is logged.
      if (!tab) throw new Error("Your browser blocked the new tab. Allow it and try again.");
      const { phone } = await adminTools().viewContact(enquiry.id);
      const url = whatsAppToShowroom(enquiry, phone);
      if (!url) throw new Error("This showroom has no WhatsApp number.");
      tab.opener = null;
      tab.location.replace(url);
    },
    {
      success: () => "Send the message in WhatsApp, then mark the enquiry as passed on.",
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
