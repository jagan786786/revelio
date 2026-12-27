"use client";

import { useAuth } from "@clerk/nextjs";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";

import { useRetryKey } from "@/hooks/use-retry-key";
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
export function usePurchaseForm(start: StartingPoint, onSent: () => void) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const keyFor = useRetryKey();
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
    onSuccess: async () => {
      toast.success("Thank you. We check it before it counts.");
      onSent();
      await queryClient.invalidateQueries({ queryKey: fairquoteKeys.purchaseReports(sessionId) });
    },
    onError: (error) => toast.error(error.message),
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
