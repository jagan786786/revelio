"use client";

import { useState } from "react";

import { isUnusualAmount } from "@/services/fairquote";
import { useAdminMutation } from "./use-admin-mutation";

type Options<Result, Values> = {
  success: (result: Result, values: Values) => string;
  changes: readonly (readonly unknown[])[];
  onSuccess?: (result: Result, values: Values) => void;
};

/**
 * Saving something with amounts. When the API says an amount looks like a typing mistake,
 * `unusual` holds its message (show it with <UnusualAmountNotice>) and `saveAnyway` sends the
 * same values again, confirmed. Changing the form and submitting again starts over.
 */
export function useConfirmedSave<Result, Values>(
  save: (values: Values, confirmUnusual: boolean) => Promise<Result>,
  { success, changes, onSuccess }: Options<Result, Values>,
) {
  const [unusual, setUnusual] = useState<{ message: string; values: Values } | null>(null);
  const mutation = useAdminMutation(
    ({ values, confirmed }: { values: Values; confirmed: boolean }) => save(values, confirmed),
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
      mutation.mutate({ values, confirmed: false });
    },
    saveAnyway: () => {
      if (unusual) mutation.mutate({ values: unusual.values, confirmed: true });
    },
    unusual: unusual?.message ?? null,
    saving: mutation.isPending,
  };
}
