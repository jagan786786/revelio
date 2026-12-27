"use client";

import { useAuth } from "@clerk/nextjs";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  fairquoteKeys,
  purchaseReports,
  purchaseShowroomsQuery,
  type NewPurchaseReport,
} from "@/services/fairquote";
import type { StartingPoint } from "../lib/from-quote";
import {
  purchaseSchema,
  startingValues,
  toReport,
  type PurchaseOutput,
  type PurchaseValues,
} from "../lib/schema";

/** The form, its showrooms, and sending it. */
export function usePurchaseForm(
  start: StartingPoint,
  keyFor: (content: unknown) => string,
  onSent: () => void,
) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const showrooms = useQuery({
    ...purchaseShowroomsQuery(sessionId, start.variantId),
    enabled: start.showroomName === null && Boolean(sessionId),
  });
  const form = useForm<PurchaseValues, unknown, PurchaseOutput>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: startingValues(start),
  });
  const charges = useFieldArray({ control: form.control, name: "charges" });
  const send = useMutation({
    mutationFn: (report: NewPurchaseReport) =>
      purchaseReports().reportPurchase(report, keyFor(report)),
    onSuccess: () => {
      toast.success("Thank you. We check it before it counts.");
      // An answer that comes late must not close what they opened since.
      if (open.current) onSent();
    },
    onError: (error) => toast.error(error.message),
    // After an error too: "you already told us" means that the list has it.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.purchaseReports(sessionId) }),
  });
  return {
    form,
    charges,
    showrooms: showrooms.data ?? [],
    showroomsFailed: showrooms.isError,
    sending: send.isPending,
    onSubmit: form.handleSubmit((values) => send.mutate(toReport(start, values))),
  };
}
