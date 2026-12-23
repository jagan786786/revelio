"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminKeys } from "@/services/fairquote";

type Options<Result, Input> = {
  /** The toast after it worked. */
  success: (result: Result, input: Input) => string;
  /** Lists this changes, besides the home page and the activity log. */
  changes?: readonly (readonly unknown[])[];
  onSuccess?: (result: Result, input: Input) => void;
  /** Return true when the error is shown elsewhere, so no toast is needed. */
  onError?: (error: Error, input: Input) => boolean | void;
};

/**
 * Saving in the admin tools: say what happened, then read the affected lists again. After an
 * error too: it often means someone else changed the same thing first.
 */
export function useAdminMutation<Result, Input>(
  save: (input: Input) => Promise<Result>,
  { success, changes = [], onSuccess, onError }: Options<Result, Input>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: (result, input) => {
      toast.success(success(result, input));
      onSuccess?.(result, input);
    },
    // The API's own wording: it is written for the person reading it.
    onError: (error, input) => {
      if (onError?.(error, input) !== true) toast.error(error.message);
    },
    onSettled: () =>
      Promise.all(
        [adminKeys.overview, adminKeys.activity, ...changes].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}
