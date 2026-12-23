"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools } from "@/services/fairquote";
import { stateSchema, type StateValues } from "../lib/schema";

const blank: StateValues = { code: "", name: "", lowPercent: "", highPercent: "", source: "" };

/** Opens a state, with its insurance range. */
export function useAddStateForm() {
  const form = useForm<StateValues>({ resolver: zodResolver(stateSchema), defaultValues: blank });
  const save = useAdminMutation(
    ({ lowPercent, highPercent, ...state }: StateValues) =>
      adminTools().addState({
        ...state,
        lowPercent: Number(lowPercent),
        highPercent: Number(highPercent),
      }),
    {
      success: (_, { name }) => `${name} added. Next: its road tax and registration rules.`,
      changes: [adminKeys.rules, adminKeys.areas],
      onSuccess: () => form.reset(blank),
    },
  );
  return {
    form,
    saving: save.isPending,
    onSubmit: form.handleSubmit((values) => save.mutate(values)),
  };
}
