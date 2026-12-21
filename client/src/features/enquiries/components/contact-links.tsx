import { Mail, MessageCircle, Phone } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ContactLinks as Links } from "@/services/fairquote";

/** Buttons that open a call, a WhatsApp chat or an email. Links were allow-listed on arrival. */
export function ContactLinks({ links }: { links: Links }) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.call && (
        <Button asChild size="sm">
          <a href={links.call}>
            <Phone aria-hidden /> Call
          </a>
        </Button>
      )}
      {links.whatsapp && (
        <Button asChild size="sm" variant="outline">
          <a href={links.whatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden /> WhatsApp
          </a>
        </Button>
      )}
      {links.email && (
        <Button asChild size="sm" variant="outline">
          <a href={links.email}>
            <Mail aria-hidden /> Email
          </a>
        </Button>
      )}
    </div>
  );
}
