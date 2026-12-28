"use client";

import { Send } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import type { CarVariant, Showroom } from "@/services/fairquote";

export type ContactShowroomProps = {
  showroom: Pick<Showroom, "id" | "name" | "offerId" | "contact">;
  variant: Pick<CarVariant, "id">;
};

/** With the form libraries, only for those who open it. */
const ContactForm = dynamic(() => import("./contact-form"), {
  loading: () => <CardSkeleton label="Loading the form…" />,
});

const contactButton = (open: () => void) => (
  <Button variant="outline" size="sm" onClick={open}>
    <Send aria-hidden /> Contact this showroom
  </Button>
);

/** "Contact this showroom": an enquiry form for signed-in buyers who may send one. */
export function ContactShowroom(props: ContactShowroomProps) {
  const [started, setStarted] = useState(false);
  return (
    <RequirePermission permission="enquiries:create">
      {started ? (
        <ContactForm {...props} closed={contactButton} />
      ) : (
        contactButton(() => setStarted(true))
      )}
    </RequirePermission>
  );
}
