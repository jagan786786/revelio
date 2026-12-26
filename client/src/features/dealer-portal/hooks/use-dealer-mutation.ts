"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { fairquoteKeys } from "@/services/fairquote";

/**
 * Saving on the dealers' side: say what happened, then read it all again. After an error too: often a
 * colleague changed the same thing first, or this person doesn't work there any more.
 */
export function useDealerMutation<Result, Input = void>(
  save: (input: Input) => Promise<Result>,
  success: string | null,
  onSuccess?: (result: Result, input: Input) => void,
) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: (result, input) => {
      if (success) toast.success(success);
      onSuccess?.(result, input);
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: fairquoteKeys.dealer(sessionId) }),
  });
}
