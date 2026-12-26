"use client";

import { CheckCircle2 } from "lucide-react";

import { useContactShowroom } from "../hooks/use-contact-showroom";
import { BuyerContactForm } from "./buyer-contact-form";
import { ContactLinks } from "./contact-links";
import type { ContactShowroomProps } from "./contact-showroom";

/** The enquiry form, and then the receipt. Loaded when it is opened (contact-showroom.tsx). */
export default function ContactForm({
  showroom,
  variant,
  onClose,
}: ContactShowroomProps & { onClose: () => void }) {
  const { form, channels, sending, receipt, onSubmit } = useContactShowroom(showroom, variant);

  if (receipt) {
    return (
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="size-4 text-success" aria-hidden />
          We have your enquiry for {receipt.showroomName}. Your reference is {receipt.reference}.
        </p>
        <p className="text-sm text-muted-foreground">
          We’ll tell you when we’ve passed it on. In a hurry? Contact them yourself:
        </p>
        <ContactLinks links={receipt.links} />
      </div>
    );
  }

  return (
    <BuyerContactForm
      form={form}
      channels={channels}
      recipient={showroom.name}
      submitLabel={`Send to ${showroom.name}`}
      sending={sending}
      onSubmit={onSubmit}
      onCancel={onClose}
    />
  );
}
