"use client";

import { useState } from "react";

import { isUnusualAmount, type Confirmation } from "@/services/fairquote";
import { useAdminMutation } from "./use-admin-mutation";

type Options<Result, Values> = {
  success: (result: Result, values: Values) => string;
  changes: readonly (readonly unknown[])[];
  onSuccess?: (result: Result, values: Values) => void;
};

/**
 * Saving something with amounts. When the API says an amount looks like a typing mistake,
 * `unusual` holds its message (show it with <UnusualAmountNotice>) and `saveAnyway` sends the
 * same values again, with the message they said yes to: if the API would now say something else
 * (another price was published meanwhile), it asks again. Changing the form and submitting again starts over.
 */
export function useConfirmedSave<Result, Values>(
  save: (values: Values, confirmation: Confirmation) => Promise<Result>,
  { success, changes, onSuccess }: Options<Result, Values>,
) {
  const [unusual, setUnusual] = useState<{ message: string; values: Values } | null>(null);
  const mutation = useAdminMutation(
    ({ values, confirmation }: { values: Values; confirmation: Confirmation }) =>
      save(values, confirmation),
    {
      changes,
      success: (result, { values }) => success(result, values),
      onSuccess: (result, { values }) => {
        setUnusual(null);
        onSuccess?.(result, values);
      },
      onError: (error, { values }) => {
        if (!isUnusualAmount(error)) return false;
        setUnusual({ message: error.message, values });
        return true;
      },
    },
  );
  return {
    submit: (values: Values) => {
      setUnusual(null);
      mutation.mutate({ values, confirmation: { confirmUnusual: false } });
    },
    saveAnyway: () => {
      if (!unusual) return;
      const confirmation = { confirmUnusual: true, reviewedWarning: unusual.message };
      mutation.mutate({ values: unusual.values, confirmation });
    },
    unusual: unusual?.message ?? null,
    saving: mutation.isPending,
  };
}
