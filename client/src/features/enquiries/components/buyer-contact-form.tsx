"use client";

import type { FormEvent } from "react";
import type { UseFormReturn } from "react-hook-form";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { ContactChannel } from "@/services/fairquote";
import type { EnquiryOutput, EnquiryValues } from "../lib/schema";

const channelLabel: Record<ContactChannel, string> = {
  call: "Phone call",
  whatsapp: "WhatsApp",
  email: "Email",
};

type BuyerContactFormProps = {
  form: UseFormReturn<EnquiryValues, unknown, EnquiryOutput>;
  /** Who gets the details: the only showroom that does. */
  recipient: string;
  /** What for, after "so they can contact me about": "this car". */
  about?: string;
  /** How they may get in touch; empty = not asked, and no message either. */
  channels?: ContactChannel[];
  submitLabel: string;
  sending: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onCancel: () => void;
};

/** Name, number and consent: everywhere a buyer lets one showroom know who they are. */
export function BuyerContactForm({
  form,
  recipient,
  about = "this car",
  channels = [],
  submitLabel,
  sending,
  onSubmit,
  onCancel,
}: BuyerContactFormProps) {
  const { control } = form;
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2"
        aria-label={`Contact ${recipient}`}
        noValidate
      >
        <TextField control={control} name="buyerName" label="Your name" autoComplete="name" />
        <TextField
          control={control}
          name="phone"
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="98490 12345"
        />
        {channels.length > 0 && (
          <>
            <SelectField
              control={control}
              name="preferredContact"
              label="How should they reach you?"
              options={channels.map((value) => ({ value, label: channelLabel[value] }))}
            />
            <TextField
              control={control}
              name="message"
              label="Message (optional)"
              placeholder="Best price for delivery this month?"
            />
          </>
        )}
        <FormField
          control={control}
          name="consent"
          render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <div className="flex items-start gap-2">
                <FormControl>
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-primary"
                    checked={field.value}
                    onChange={(event) => field.onChange(event.target.checked)}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                  />
                </FormControl>
                <FormLabel className="font-normal leading-snug">
                  Share my name and mobile number with {recipient} so they can contact me about{" "}
                  {about}.
                </FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={sending}>
            {sending ? "Sending…" : submitLabel}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <p className="text-xs text-muted-foreground">
            Only this showroom gets your number. You can delete it any time in Settings.
          </p>
        </div>
      </form>
    </Form>
  );
}
