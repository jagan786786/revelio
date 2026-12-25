"use client";

import { useAuth } from "@clerk/nextjs";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { useRetryKey } from "@/hooks/use-retry-key";
import {
  fairquoteKeys,
  priceReports,
  type NewPriceReport,
  type ReportSubject,
} from "@/services/fairquote";
import { reportSchema, type ReportValues } from "../lib/schema";

/** The form, sending it, and the receipt with its reference. */
export function useReportPrice({ amounts, ...subject }: ReportSubject) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const keyFor = useRetryKey();
  const only = amounts.length === 1 ? amounts[0]?.code : undefined;
  const form = useForm<ReportValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: { code: only ?? "", expected: "", message: "" },
  });
  const send = useMutation({
    mutationFn: (report: NewPriceReport) => priceReports().reportPrice(report, keyFor(report)),
    onSuccess: () => {
      form.reset();
      void queryClient.invalidateQueries({ queryKey: fairquoteKeys.priceReports(sessionId) });
    },
    onError: (error) => toast.error(error.message),
  });
  const onSubmit = form.handleSubmit(({ code, expected, message }) => {
    const shown = amounts.find((one) => one.code === code);
    if (!shown) return;
    send.mutate({
      ...subject,
      code: code.replaceAll("-", "_"),
      shown: shown.amount,
      expected: expected === "" ? null : Number(expected),
      message: message || null,
    });
  });
  return { form, onSubmit, sending: send.isPending, receipt: send.data ?? null };
}
