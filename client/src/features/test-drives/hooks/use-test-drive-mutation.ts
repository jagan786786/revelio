"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { fairquoteKeys } from "@/services/fairquote";

/** Books, moves or cancels; then the times and the bookings are read again, also after a refusal. */
export function useTestDriveMutation<Input>(
  save: (input: Input) => Promise<unknown>,
  success: string,
  onSuccess: () => void = () => undefined,
) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: () => {
      toast.success(success);
      onSuccess();
    },
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.testDrives(sessionId) }),
  });
}
