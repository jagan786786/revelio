"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { useAccount } from "@/features/account";
import {
  fairquoteKeys,
  sendEnquiry,
  type CarVariant,
  type ContactChannel,
  type EnquiryReceipt,
  type Showroom,
} from "@/services/fairquote";
import { enquirySchema, type EnquiryOutput, type EnquiryValues } from "../lib/schema";

/** A fresh key per enquiry: retries and double clicks reuse it, so the API stores one. */
const newKey = () => crypto.randomUUID();

/**
 * State for <ContactShowroom>: the form, the send call and the receipt. The buyer's name and
 * phone live only in this form's memory and the request; nothing is written to browser
 * storage, and the form is cleared once sent.
 */
export function useContactShowroom(showroom: Showroom, variant: CarVariant) {
  const { account } = useAccount();
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [receipt, setReceipt] = useState<EnquiryReceipt | null>(null);

  const channels: ContactChannel[] = [
    "call",
    ...(showroom.contact?.whatsapp ? (["whatsapp"] as const) : []),
    ...(showroom.contact?.email ? (["email"] as const) : []),
  ];

  const form = useForm<EnquiryValues, unknown, EnquiryOutput>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      buyerName: account?.fullName ?? "",
      phone: "",
      preferredContact: "call",
      message: "",
      consent: false,
    },
  });

  const send = useMutation({
    mutationFn: (values: EnquiryOutput) =>
      sendEnquiry(
        {
          showroomId: showroom.id,
          variantId: variant.id,
          offerId: showroom.offerId ?? null,
          buyerName: values.buyerName,
          phone: values.phone,
          preferredContact: values.preferredContact,
          message: values.message || null,
        },
        idempotencyKey,
      ),
    onSuccess: (sent) => {
      setReceipt(sent);
      form.reset();
      setIdempotencyKey(newKey());
      void queryClient.invalidateQueries({ queryKey: fairquoteKeys.myEnquiries(sessionId) });
      toast.success(`We have your enquiry for ${sent.showroomName}`);
    },
    onError: (error) => toast.error(error.message),
  });

  return {
    open,
    setOpen,
    form,
    channels,
    sending: send.isPending,
    receipt,
    onSubmit: form.handleSubmit((values) => send.mutate(values)),
  };
}
