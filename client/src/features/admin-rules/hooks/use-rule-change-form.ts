"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { useAdminMutation } from "@/features/admin-shell";
import { addDays, todayInIndia } from "@/lib/dates";
import {
  adminKeys,
  adminTools,
  type RuleCharge,
  type RulePreview,
  type TaxRule,
} from "@/services/fairquote";
import { ruleChangeSchema, type RuleChangeValues } from "../lib/schema";

/** A new version of a rule: try it on real cars first, then save exactly what was tried. */
export function useRuleChangeForm(rule: TaxRule, onDone: () => void) {
  const { kind } = rule.charge;
  const form = useForm<RuleChangeValues>({
    resolver: zodResolver(ruleChangeSchema(kind)),
    defaultValues: {
      amount: String(rule.charge.kind === "percent" ? rule.charge.percent : rule.charge.rupees),
      effectiveFrom: addDays(todayInIndia(), 1),
      ends: "same",
      effectiveUntil: "",
      issuingAuthority: rule.issuingAuthority ?? "",
      sourceReference: "",
      notes: "",
    },
  });
  const chargeOf = ({ amount }: RuleChangeValues): RuleCharge =>
    kind === "percent"
      ? { kind: "percent", percent: Number(amount) }
      : { kind: "fixed", rupees: Number(amount) };

  const preview = useMutation({
    mutationFn: async (
      values: RuleChangeValues,
    ): Promise<{ values: RuleChangeValues; result: RulePreview }> => ({
      values,
      result: await adminTools().previewRule(rule.id, chargeOf(values), values.effectiveFrom),
    }),
    onError: (error) => toast.error(error.message),
  });
  const save = useAdminMutation(
    (values: RuleChangeValues) =>
      adminTools().replaceRule(rule.id, {
        charge: chargeOf(values),
        effectiveFrom: values.effectiveFrom,
        ...(values.ends === "same"
          ? {}
          : { effectiveUntil: values.ends === "date" ? values.effectiveUntil : null }),
        issuingAuthority: values.issuingAuthority,
        sourceReference: values.sourceReference,
        notes: values.notes || null,
      }),
    {
      success: () => "Saved. It starts on its date, and you can undo it here.",
      changes: [adminKeys.rules],
      onSuccess: onDone,
    },
  );

  return {
    form,
    onPreview: form.handleSubmit((values) => preview.mutate(values)),
    previewing: preview.isPending,
    preview: preview.data?.result ?? null,
    /** Only the dates change, e.g. a waiver that was extended. */
    sameCharge:
      preview.data !== undefined &&
      Number(preview.data.values.amount) ===
        (rule.charge.kind === "percent" ? rule.charge.percent : rule.charge.rupees),
    /** Back to the form: what was tried no longer matches. */
    change: preview.reset,
    save: () => {
      if (preview.data) save.mutate(preview.data.values);
    },
    saving: save.isPending,
  };
}
