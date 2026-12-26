"use client";

import { CheckCircle2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import type { CarVariant, Showroom } from "@/services/fairquote";
import { useContactShowroom } from "../hooks/use-contact-showroom";
import { BuyerContactForm } from "./buyer-contact-form";
import { ContactLinks } from "./contact-links";

type ContactShowroomProps = { showroom: Showroom; variant: CarVariant };

function ContactForm({ showroom, variant }: ContactShowroomProps) {
  const { open, setOpen, form, channels, sending, receipt, onSubmit } = useContactShowroom(
    showroom,
    variant,
  );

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

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Send aria-hidden /> Contact this showroom
      </Button>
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
      onCancel={() => setOpen(false)}
    />
  );
}

/** "Contact this showroom": an enquiry form for signed-in buyers who may send one. */
export function ContactShowroom(props: ContactShowroomProps) {
  return (
    <RequirePermission permission="enquiries:create">
      <ContactForm {...props} />
    </RequirePermission>
  );
}
