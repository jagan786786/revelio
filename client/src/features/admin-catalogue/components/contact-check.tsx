"use client";

import { MailCheck, MailQuestion } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminShowroom, CheckedChannel } from "@/services/fairquote";
import { useContactCheck } from "../hooks/use-contact-check";

type Props = { showroom: AdminShowroom; channel: CheckedChannel };

const NOT_YET = {
  email: "no enquiries are emailed there.",
  whatsapp: "the inbox doesn’t offer it.",
} as const;

/** Whether the showroom's email address or WhatsApp number is really theirs, and how to find out. */
export function ContactCheck({ showroom, channel }: Props) {
  const { allowed, open, toggle, code, setCode, busy, send, confirm } = useContactCheck(
    showroom,
    channel,
  );
  const address = showroom[channel];
  const shown = channel === "whatsapp" ? `WhatsApp ${address ?? ""}` : address;
  const word = channel === "whatsapp" ? "WhatsApp" : "Email";
  if (!address) return null;
  if (channel === "whatsapp" ? showroom.whatsappConfirmed : showroom.emailConfirmed) {
    return (
      <p className="flex w-full items-center gap-1.5 text-xs text-muted-foreground">
        <MailCheck className="size-3.5 text-success" aria-hidden /> {shown}, confirmed
      </p>
    );
  }
  return (
    <div className="w-full space-y-2">
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <MailQuestion className="size-3.5" aria-hidden /> {shown}, not confirmed: {NOT_YET[channel]}
        {allowed ? (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-label={`Confirm the ${channel === "whatsapp" ? "WhatsApp number" : "email address"} of ${showroom.name}`}
            className="font-semibold text-primary hover:underline"
          >
            Confirm it
          </button>
        ) : (
          "An admin has to confirm it."
        )}
      </p>
      {open && (
        <form
          className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          <p className="w-full text-xs text-muted-foreground">
            Send a code, then ring {showroom.name} on a number you trust and ask for it.
          </p>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={send}>
            Send code
          </Button>
          <Input
            aria-label={`${word} code for ${showroom.name}`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="123456"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-28 tabular-nums"
          />
          <Button type="submit" size="sm" disabled={busy || code.length !== 6}>
            Confirm
          </Button>
        </form>
      )}
    </div>
  );
}
