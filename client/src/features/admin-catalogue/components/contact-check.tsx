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
  const check = useContactCheck(showroom, channel);
  const { allowed, open, toggle, confirm } = check;
  const address = showroom[channel];
  const shown = channel === "whatsapp" ? `WhatsApp ${address ?? ""}` : address;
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
          {channel === "email" ? (
            <EmailCode showroom={showroom} check={check} />
          ) : (
            <WhatsAppStatement showroom={showroom} check={check} />
          )}
          <Button type="submit" size="sm" disabled={check.busy || !check.complete}>
            Confirm
          </Button>
        </form>
      )}
    </div>
  );
}

type FieldsProps = { showroom: AdminShowroom; check: ReturnType<typeof useContactCheck> };

function EmailCode({ showroom, check }: FieldsProps) {
  return (
    <>
      <p className="w-full text-xs text-muted-foreground">
        Send a code, then ring {showroom.name} on a number you trust and ask for it.
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={check.busy}
        onClick={check.sendCode}
      >
        Send code
      </Button>
      <Input
        aria-label={`Email code for ${showroom.name}`}
        inputMode="numeric"
        autoComplete="off"
        placeholder="123456"
        value={check.proof}
        onChange={(event) => check.setProof(event.target.value)}
        className="w-28 tabular-nums"
      />
    </>
  );
}

/** We can't send a WhatsApp message ourselves, so this is the admin's word, and it is kept. */
function WhatsAppStatement({ showroom, check }: FieldsProps) {
  return (
    <>
      <p className="w-full text-xs text-muted-foreground">
        Ring {showroom.name} on a number you found somewhere else, such as the brand’s website, and
        ask for its WhatsApp number. Confirm only if it is this one. Your name and what you write
        here are kept.
      </p>
      <Input
        aria-label={`How you checked the WhatsApp number of ${showroom.name}`}
        autoComplete="off"
        maxLength={300}
        placeholder="Which number you rang, and where you found it"
        value={check.proof}
        onChange={(event) => check.setProof(event.target.value)}
        className="min-w-60 flex-1"
      />
    </>
  );
}
