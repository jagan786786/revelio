"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { usePermissions } from "@/features/account";
import {
  adminKeys,
  confirmShowroomEmail,
  sendShowroomEmailCode,
  type AdminShowroom,
} from "@/services/fairquote";

/** Confirming one showroom's email address: send a code there, then enter what they read out. */
export function useEmailCheck(showroom: AdminShowroom) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const onError = (error: Error) => toast.error(error.message);

  const sending = useMutation({
    mutationFn: () => sendShowroomEmailCode(showroom.id),
    onSuccess: () => toast.success(`Code sent to ${showroom.email ?? ""}`),
    onError,
  });
  const confirming = useMutation({
    mutationFn: () => confirmShowroomEmail(showroom.id, code),
    onSuccess: () => {
      toast.success(`${showroom.name} gets enquiries by email from now on, if that is switched on`);
      setOpen(false);
      setCode("");
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError,
  });

  return {
    /** Not everyone who may type an address may let buyers’ numbers go there. */
    allowed: can("showroom-emails:confirm"),
    open,
    toggle: () => setOpen((now) => !now),
    code,
    setCode: (value: string) => setCode(value.replace(/\D/g, "").slice(0, 6)),
    busy: sending.isPending || confirming.isPending,
    send: () => sending.mutate(),
    confirm: () => confirming.mutate(),
  };
}
