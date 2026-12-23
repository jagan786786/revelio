"use client";

import { Phone } from "lucide-react";
import { useState } from "react";

import { useAdminMutation } from "@/features/admin-shell";
import { adminTools } from "@/services/fairquote";

/** The buyer's number, shown on request: the activity log keeps who asked for it. */
export function BuyerPhone({ enquiryId, masked }: { enquiryId: string; masked: string }) {
  const [phone, setPhone] = useState<string | null>(null);
  const view = useAdminMutation(() => adminTools().viewContact(enquiryId), {
    success: () => "Number shown. The activity log keeps a note of it.",
    onSuccess: (contact) => setPhone(contact.phone),
  });
  const className =
    "inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline";
  if (phone !== null) {
    return (
      <a className={className} href={`tel:${phone}`}>
        <Phone className="size-3.5" aria-hidden /> {phone}
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span className="tabular-nums">{masked}</span>
      <button
        type="button"
        className={className}
        disabled={view.isPending}
        onClick={() => view.mutate(undefined)}
      >
        Show number
      </button>
    </span>
  );
}
