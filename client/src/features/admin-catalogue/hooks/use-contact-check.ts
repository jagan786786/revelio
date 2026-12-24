"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { usePermissions } from "@/features/account";
import {
  adminKeys,
  confirmShowroomContact,
  sendShowroomEmailCode,
  writeShowroomWhatsAppCode,
  type AdminShowroom,
  type CheckedChannel,
} from "@/services/fairquote";

/** Confirming a showroom's email address or WhatsApp number: send a code, enter what they read out. */
export function useContactCheck(showroom: AdminShowroom, channel: CheckedChannel) {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const onError = (error: Error) => toast.error(error.message);

  const sending = useMutation({
    mutationFn: async (tab: Window | null) => {
      if (channel === "email") return sendShowroomEmailCode(showroom.id);
      if (!tab) throw new Error("Your browser blocked the new tab. Allow it and try again.");
      const { link } = await writeShowroomWhatsAppCode(showroom.id);
      tab.opener = null;
      tab.location.replace(link);
    },
    onSuccess: () =>
      toast.success(
        channel === "email"
          ? `Code sent to ${showroom.email ?? ""}`
          : "Send the message in WhatsApp, then ring the showroom.",
      ),
    onError: (error, tab) => {
      tab?.close();
      onError(error);
    },
  });
  const confirming = useMutation({
    mutationFn: () => confirmShowroomContact(showroom.id, channel, code),
    onSuccess: () => {
      toast.success(
        `Confirmed. ${showroom.name} can get buyers’ enquiries ${channel === "email" ? "by email" : "on WhatsApp"} now.`,
      );
      setOpen(false);
      setCode("");
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError,
  });

  return {
    /** Not everyone who may type these may let buyers’ numbers go there. */
    allowed: can("showroom-contacts:confirm"),
    open,
    toggle: () => setOpen((now) => !now),
    code,
    setCode: (value: string) => setCode(value.replace(/\D/g, "").slice(0, 6)),
    busy: sending.isPending || confirming.isPending,
    // The tab is opened by the click itself: browsers block one that opens after an answer.
    send: () => sending.mutate(channel === "whatsapp" ? window.open("", "_blank") : null),
    confirm: () => confirming.mutate(),
  };
}
