"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { usePermissions } from "@/features/account";
import {
  adminKeys,
  confirmShowroomEmail,
  confirmShowroomWhatsApp,
  sendShowroomEmailCode,
  type AdminShowroom,
  type CheckedChannel,
} from "@/services/fairquote";

/** The API's shortest answer to "how did you check it?". */
const SHORTEST_HOW = 10;

/** What the admin enters: the code from the email, or how they checked the WhatsApp number. */
const CHANNELS = {
  email: {
    how: "by email",
    clean: (text: string) => text.replace(/\D/g, "").slice(0, 6),
    complete: (proof: string) => proof.length === 6,
    confirm: (showroom: AdminShowroom, proof: string) => confirmShowroomEmail(showroom.id, proof),
  },
  whatsapp: {
    how: "on WhatsApp",
    clean: (text: string) => text,
    complete: (proof: string) => proof.trim().length >= SHORTEST_HOW,
    // With the number that is on the screen: another one, saved meanwhile, wasn't checked.
    confirm: (showroom: AdminShowroom, proof: string) =>
      confirmShowroomWhatsApp(showroom.id, showroom.whatsapp ?? "", proof.trim()),
  },
} as const;

/** Confirming that a showroom's email address or WhatsApp number is really the showroom's. */
export function useContactCheck(showroom: AdminShowroom, channel: CheckedChannel) {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [proof, setProof] = useState("");
  const { how, clean, complete, confirm } = CHANNELS[channel];
  const onError = (error: Error) => toast.error(error.message);

  const sending = useMutation({
    mutationFn: () => sendShowroomEmailCode(showroom.id),
    onSuccess: () => toast.success(`Code sent to ${showroom.email ?? ""}`),
    onError,
  });
  const confirming = useMutation({
    mutationFn: () => confirm(showroom, proof),
    onSuccess: () => {
      toast.success(`Confirmed. ${showroom.name} can get buyers’ enquiries ${how} now.`);
      setOpen(false);
      setProof("");
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError,
  });

  return {
    /** Not everyone who may type these may let buyers’ numbers go there. */
    allowed: can("showroom-contacts:confirm"),
    open,
    toggle: () => setOpen((now) => !now),
    proof,
    setProof: (text: string) => setProof(clean(text)),
    complete: complete(proof),
    busy: sending.isPending || confirming.isPending,
    sendCode: () => sending.mutate(),
    confirm: () => confirming.mutate(),
  };
}
