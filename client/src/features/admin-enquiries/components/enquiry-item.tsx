"use client";

import { MessageCircle, Phone } from "lucide-react";
import { useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { daysSince, formatMoment } from "@/lib/dates";
import { CLOSE_REASONS, type AdminEnquiry, type CloseReason } from "@/services/fairquote";
import type { InboxState } from "../hooks/use-inbox";
import { closeReasonLabel, statusLabel } from "../lib/labels";
import { BuyerPhone } from "./buyer-phone";
import { SendOnWhatsApp } from "./send-on-whatsapp";
import { EnquiryDetail } from "./enquiry-detail";

type Props = { enquiry: AdminEnquiry; state: InboxState };

const channelName = { email: "Email", whatsapp: "WhatsApp" } as const;
const linkClass = "inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline";
/** After this many days without being passed on, the buyer has waited too long. */
const LATE_DAYS = 2;

/** One enquiry: who asks for what, how to reach the buyer and the showroom, and what's next. */
export function EnquiryItem({ enquiry: e, state }: Props) {
  const [showDetail, setShowDetail] = useState(false);
  const waited = daysSince(e.createdAt);
  return (
    <li className="space-y-2 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {e.showroomName} · <span className="font-normal">{e.variantName}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {formatMoment(e.createdAt)} · ref {e.id.slice(0, 8).toUpperCase()}
            {e.consentedAt ? " · consent given" : " · no consent on record: don’t share"}
          </p>
        </div>
        <div className="flex gap-1.5">
          {e.status === "new" && waited >= LATE_DAYS && (
            <Badge variant="warning">Waiting {waited} days</Badge>
          )}
          <Badge variant={e.status === "new" ? "default" : "muted"}>
            {statusLabel[e.status]}
            {e.closeReason && `: ${closeReasonLabel[e.closeReason]}`}
          </Badge>
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-sm">
        <span className="font-medium">{e.buyerName}</span>
        <BuyerPhone enquiryId={e.id} masked={e.phone} />
        <span className="text-muted-foreground">prefers {e.preferredContact}</span>
      </p>
      {e.message && <p className="text-sm text-muted-foreground">“{e.message}”</p>}
      <ShowroomLine contact={e.showroomContact} />
      <Actions enquiry={e} state={state} />
      <button
        type="button"
        aria-expanded={showDetail}
        onClick={() => setShowDetail((open) => !open)}
        className="text-sm text-primary underline-offset-2 hover:underline"
      >
        {showDetail ? "Hide notes and history" : "Notes and history"}
      </button>
      {showDetail && <EnquiryDetail id={e.id} />}
    </li>
  );
}

function ShowroomLine({ contact }: { contact: AdminEnquiry["showroomContact"] }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
      Showroom:
      <a className={linkClass} href={`tel:${contact.phone}`}>
        <Phone className="size-3.5" aria-hidden /> {contact.phone}
      </a>
      {contact.whatsapp && (
        <a
          className={linkClass}
          href={`https://wa.me/${contact.whatsapp.replace(/\D/g, "")}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
        </a>
      )}
      {contact.email && (
        <a className={linkClass} href={`mailto:${contact.email}`}>
          {contact.email}
        </a>
      )}
      {contact.unconfirmed.length > 0 && (
        <span className="text-xs">
          {contact.unconfirmed.map((one) => channelName[one]).join(" and ")} not confirmed yet: an
          admin does that on Showrooms and cars.
        </span>
      )}
    </p>
  );
}

function Actions({ enquiry, state }: Props) {
  const { moving, markSent, close, reopen } = state;
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState<CloseReason | null>(null);
  const busy = moving === enquiry.id;

  if (enquiry.status === "closed") {
    return (
      <Button size="sm" variant="outline" disabled={busy} onClick={() => reopen(enquiry.id)}>
        Reopen
      </Button>
    );
  }
  if (closing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Select value={reason ?? ""} onValueChange={(value) => setReason(value as CloseReason)}>
          <SelectTrigger aria-label="Why close it" className="w-60">
            <SelectValue placeholder="Why close it?" />
          </SelectTrigger>
          <SelectContent>
            {CLOSE_REASONS.map((option) => (
              <SelectItem key={option} value={option}>
                {closeReasonLabel[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          disabled={busy || reason === null}
          onClick={() => reason && close(enquiry.id, reason)}
        >
          Close enquiry
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setClosing(false)}>
          Cancel
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {enquiry.status === "new" && <SendOnWhatsApp enquiry={enquiry} />}
      {enquiry.status === "new" && (
        <Button
          size="sm"
          disabled={busy || !enquiry.consentedAt}
          onClick={() => markSent(enquiry.id)}
        >
          Mark passed to showroom
        </Button>
      )}
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setClosing(true)}>
        Close
      </Button>
    </div>
  );
}
