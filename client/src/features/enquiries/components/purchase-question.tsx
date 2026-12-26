"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { answerPurchase, fairquoteKeys, type Enquiry } from "@/services/fairquote";

/** The showroom says that the car was bought there. Only the buyer's answer makes it count. */
export function PurchaseQuestion({ enquiry }: { enquiry: Enquiry }) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const answer = useMutation({
    mutationFn: (bought: boolean) => answerPurchase(enquiry.id, bought),
    onSuccess: () => toast.success("Thank you"),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.myEnquiries(sessionId) }),
  });
  if (enquiry.bought !== null) {
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        {enquiry.bought ? "You bought it here." : "You didn’t buy it here."}
      </p>
    );
  }
  if (!enquiry.saleReported) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span>They say you bought it there. Did you?</span>
      <Button
        size="sm"
        variant="outline"
        disabled={answer.isPending}
        onClick={() => answer.mutate(true)}
      >
        Yes, I did
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={answer.isPending}
        onClick={() => answer.mutate(false)}
      >
        No
      </Button>
    </div>
  );
}
