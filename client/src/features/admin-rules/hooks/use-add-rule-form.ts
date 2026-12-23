"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools } from "@/services/fairquote";
import { blankRule, newRuleSchema, toNewRule, type NewRuleValues } from "../lib/new-rule";

/** A rule for a case no rule covers yet, or an exception to one that does. */
export function useAddRuleForm(stateCode: string, onDone: () => void) {
  const form = useForm<NewRuleValues>({
    resolver: zodResolver(newRuleSchema),
    defaultValues: { ...blankRule(), stateCode },
  });
  const save = useAdminMutation(
    (values: NewRuleValues) => adminTools().addRule(toNewRule(values)),
    {
      success: () => "Rule added. It starts on its date, and you can undo it here.",
      changes: [adminKeys.rules],
      onSuccess: onDone,
    },
  );
  return {
    form,
    saving: save.isPending,
    onSubmit: form.handleSubmit((values) => save.mutate(values)),
  };
}
