"use client";

import { Phone } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useDealerMutation } from "../hooks/use-dealer-mutation";

/** The buyer's number, on request: each look is logged. It is forgotten when the page is left. */
export function ShowNumber({
  buyerName,
  view,
}: {
  buyerName: string;
  view: () => Promise<{ phone: string }>;
}) {
  const [phone, setPhone] = useState<string | null>(null);
  const show = useDealerMutation(view, null, (contact) => setPhone(contact.phone));
  if (phone) {
    return (
      <Button asChild size="sm">
        <a href={`tel:${phone}`}>
          <Phone /> {phone}
        </a>
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={show.isPending}
      onClick={() => show.mutate()}
      aria-label={`Show the number of ${buyerName}`}
    >
      <Phone /> Show number
    </Button>
  );
}
