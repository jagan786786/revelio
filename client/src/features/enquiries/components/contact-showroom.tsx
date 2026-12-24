"use client";

import { CheckCircle2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequirePermission } from "@/features/account";
import type { CarVariant, ContactChannel, Showroom } from "@/services/fairquote";
import { useContactShowroom } from "../hooks/use-contact-showroom";
import { ContactLinks } from "./contact-links";

const channelLabel: Record<ContactChannel, string> = {
  call: "Phone call",
  whatsapp: "WhatsApp",
  email: "Email",
};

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
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2"
        aria-label={`Contact ${showroom.name}`}
        noValidate
      >
        <FormField
          control={form.control}
          name="buyerName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Your name</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="name" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mobile number</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="98490 12345"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="preferredContact"
          render={({ field }) => (
            <FormItem>
              <FormLabel>How should they reach you?</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {channels.map((channel) => (
                    <SelectItem key={channel} value={channel}>
                      {channelLabel[channel]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="message"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Message (optional)</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Best price for delivery this month?" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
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
                  Share my name and mobile number with {showroom.name} so they can contact me about
                  this car.
                </FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={sending}>
            {sending ? "Sending…" : `Send to ${showroom.name}`}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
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

/** "Contact this showroom": an enquiry form for signed-in buyers who may send one. */
export function ContactShowroom(props: ContactShowroomProps) {
  return (
    <RequirePermission permission="enquiries:create">
      <ContactForm {...props} />
    </RequirePermission>
  );
}
