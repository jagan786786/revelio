"use client";

import { Send } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import type { CarVariant, Showroom } from "@/services/fairquote";

export type ContactShowroomProps = { showroom: Showroom; variant: CarVariant };

/** With the form libraries, only for those who open it. */
const ContactForm = dynamic(() => import("./contact-form"), {
  loading: () => <CardSkeleton label="Loading the form…" />,
});

/** "Contact this showroom": an enquiry form for signed-in buyers who may send one. */
export function ContactShowroom(props: ContactShowroomProps) {
  const [open, setOpen] = useState(false);
  return (
    <RequirePermission permission="enquiries:create">
      {open ? (
        <ContactForm {...props} onClose={() => setOpen(false)} />
      ) : (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Send aria-hidden /> Contact this showroom
        </Button>
      )}
    </RequirePermission>
  );
}
